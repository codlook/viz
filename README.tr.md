<p align="center">
  <img src="docs/assets/brand/logo.svg" alt="Codlook Chart" width="440" />
</p>

# Codlook Chart

[![CI](https://github.com/codlook/codlook-chart/actions/workflows/ci.yml/badge.svg)](https://github.com/codlook/codlook-chart/actions/workflows/ci.yml)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-1d4ed8.svg)](LICENSE)
[![Belgeler](https://img.shields.io/badge/belgeler-TR%20%7C%20EN-0b2447.svg)](https://codlook.github.io/codlook-chart/docs/)

English: [README.md](README.md) · DevExpress/Syncfusion karşılaştırması:
[reports/COMPARISON.md](reports/COMPARISON.md) · Portal İngilizce ve Türkçe (sağ üstten geçiş,
[docs/?lang=en](docs/?lang=en))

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

| Yol                                      | Açıklama                                                                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Git / GitHub sürümü                      | `git clone` veya sürüm arşivi (`codlook-chart-x.y.z.tgz`): `src/`, `vendor/`, `dist/`                                            |
| npm                                      | Henüz yayınlanmadı; paket hazır (`package.json`, `deno task pack`). İlk npm yayınından sonra `npm install codlook-chart` çalışır |
| `dist/codlook-chart/esm/index.js`            | Minified, kod bölmeli ESM; `deno task build` üretir, sürüm arşivinde gelir                                                   |
| `dist/codlook-chart/bundle/codlook-chart.min.js` | Tek dosya ESM                                                                                                                |
| `src/index.js`                           | Derlemesiz kaynak; `vendor/` ile birlikte yayınlanır                                                                         |

`vendor/` (ECharts, Leaflet, decimal.js, ExcelJS, pdfmake) yalnızca ilgili bileşen kullanıldığında
yüklenir. Ayrıntı: `docs/guides/installation.md`, sürüm notları:
[RELEASE-NOTES.md](RELEASE-NOTES.md).

## Belgeler

- [ARCHITECTURE.md](ARCHITECTURE.md) – mimari ve karar kayıtları
- [TECHNOLOGY-RESEARCH.md](TECHNOLOGY-RESEARCH.md) – teknoloji karşılaştırması
- [LICENSE-AUDIT.md](LICENSE-AUDIT.md) – bağımlılık lisansları
- [ROADMAP.md](ROADMAP.md) – geliştirme aşamaları
- [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md)
- `docs/` – geliştirici portalı (Codlook Chart'ın kendi bileşenleriyle inşa edilir): `deno task serve`
  sonrası `http://localhost:4173/docs/` – canlı örnekler, Playground, şemadan üretilen API referansı

## Durum

**0.2.0** – pivot tablo, şemadan üretilen TypeScript spec tipleri ve eklenti rehberi eklendi. 0.1.0
ile 12 fazın tamamı (Core, Chart Engine, DataGrid, Financial Engine, Report Engine, Map Engine,
DataSource & Dashboard, Designer, Documentation, Testing & Optimization, Release) tamamlandı.
Benchmark sonuçları: reports/BENCHMARKS.md. Ayrıntı için ROADMAP.md, CHANGELOG.md ve reports/.

## Lisans

MIT. Üçüncü parti bağımlılıkların lisansları `vendor/` altındaki lisans dosyalarında ve
LICENSE-AUDIT.md içinde listelenir.
