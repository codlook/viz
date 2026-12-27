<p align="center">
  <a href="https://viz.codlook.com/"><img src="docs/assets/brand/mark.svg" alt="Codlook VIZ" width="440" /></a>
</p>

<h1 align="center">Codlook VIZ</h1>

<p align="center">
  <strong>JSON yazın, raporunuz tarayıcıda çizilsin.</strong><br />
  Açık kaynaklı, tarayıcı-native raporlama, iş zekâsı ve veri görselleştirme motoru.
</p>

<p align="center">
  <a href="https://github.com/codlook/viz/actions/workflows/ci.yml"><img src="https://github.com/codlook/viz/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/lisans-MIT-159b9d.svg" alt="Lisans: MIT" /></a>
  <a href="https://viz.codlook.com/docs/"><img src="https://img.shields.io/badge/belgeler-TR%20%7C%20EN-0b2447.svg" alt="Belgeler" /></a>
  <a href="https://viz.codlook.com/"><img src="https://img.shields.io/badge/canl%C4%B1-viz.codlook.com-28d2c5.svg" alt="Canlı site" /></a>
</p>

<p align="center">
  <a href="https://viz.codlook.com/">Site</a> ·
  <a href="https://viz.codlook.com/docs/">Belgeler</a> ·
  <a href="https://viz.codlook.com/examples/">Örnekler</a> ·
  <a href="https://viz.codlook.com/docs/#/playground">Playground</a> ·
  <a href="https://viz.codlook.com/benchmarks/">Benchmark</a> ·
  <a href="README.md">English</a>
</p>

---

Grafik, veri tablosu, pivot, harita, finansal hesaplama, basılabilir rapor ve dashboard
bileşenlerini **tek bir JSON belgesiyle** tanımlayın; Codlook VIZ bunu düz ES modülleriyle doğrudan
tarayıcıda çizer. Derleme adımı, Node.js ve sunucu yoktur: statik bir dosya sunucusu yeter, aynı
JSON her arka uçla çalışır (.NET, Java, PHP, Python, Node ya da düz bir dosya).

[![Dashboard örneği](docs/assets/screenshots/dashboard.png)](https://viz.codlook.com/examples/dashboard.html)

## Öne çıkanlar

|                                |                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tek şema, tüm bileşenler**   | `chart` (17 tür, 7 finansal ön ayar), `table` (sanal kaydırma, gruplama, satır içi düzenleme, 100k satır), `pivot`, `map` (Leaflet / ECharts, 81 il yerleşik), `report` (bantlı yerleşim, grup, yürüyen toplam, parametre, `subreport`, A4/A3/Letter), `barcode` (Code128 / EAN / UPC / QR), `dashboard` (ızgara yerleşim, global filtre, çapraz filtre), `stat`, `text`, `html`, `row`, `column` ve bant düzenleyicili görsel `designer`. |
| **Dışa aktarma**               | PDF, Excel, Word (DOCX), HTML, CSV ve PNG; hepsi tarayıcıda üretilir.                                                                                                                                                                                                                                                                                                                                                                      |
| **Kuruş kaybetmeyen hesap**    | Finansal fonksiyonlar decimal.js üzerinde çalışır: KDV, iskonto, tevkifat, kur, yaşlandırma, taksit, kâr/zarar, Decimal toplayıcılar.                                                                                                                                                                                                                                                                                                      |
| **Her arka uç**                | REST (sayfalama, yeniden deneme, önbellek, kimlik sağlayıcıları), GraphQL (Relay bağlantıları), OData v4, WebSocket akışları, CSV / JSON / XLSX dosyaları, statik veri. Adlandırılmış kaynaklar bir kez çekilir, bileşenler arasında paylaşılır.                                                                                                                                                                                           |
| **Tasarımdan gelen güvenlik**  | `eval` / `Function` yok, sandbox'lı ifade motoru, beyaz listeli HTML temizleyici, prototype-pollution koruması, URL şema denetimi. Gizli bilgi spec'e yazılmaz: kimlik sağlayıcıları `render`'a geçirilir, serileştirilmez.                                                                                                                                                                                                                |
| **Çok dilli**                  | Site ve bileşen arayüzü Türkçe ve İngilizce gelir, ziyaretçinin tarayıcı dilini seçer; yeni dil site için bir sözlük dosyası, kütüphane için `addLanguage()`. Sayı ve tarih biçimleri her `Intl` yereline uyar.                                                                                                                                                                                                                            |
| **Ölçülmüş, tahmin edilmemiş** | 100k satırlık tabloda ilk çizim 333 ms, 1M satırlık veri hattı 2,0 s / 89 MB, 100k noktalı grafik 352 ms, 10k işaretçi 103 ms. Her sayı yeniden koşturabileceğiniz `benchmarks/` sayfalarından gelir: [reports/BENCHMARKS.md](reports/BENCHMARKS.md).                                                                                                                                                                                      |
| **Küçük ve tembel**            | Çekirdek 53 KB gzip; motorlar ve vendor kütüphaneleri (ECharts, Leaflet, decimal.js, ExcelJS, pdfmake) yalnızca spec kullandığında yüklenir.                                                                                                                                                                                                                                                                                               |

## Hızlı başlangıç

```html
<div id="app"></div>
<script type="module">
import { render } from "./codlook-viz/src/index.js";

render("#app", {
  type: "chart",
  chart: "bar",
  title: "Aylık satış",
  data: [
    { ay: "Ocak", satis: 12000 },
    { ay: "Şubat", satis: 18000 },
    { ay: "Mart", satis: 25000 },
  ],
  xField: "ay",
  yField: "satis",
  format: { type: "currency", currency: "TRY" },
});
</script>
```

Klasörü herhangi bir statik sunucuyla sunun (bu depoda `deno task serve`) ve sayfayı açın. `vendor/`
klasörü `src/` ile yan yana yayınlanmalıdır. Varsayılan yerel `tr-TR`; İngilizce arayüz ve ABD
biçimleri için `render`'ın üçüncü argümanı `{ locale: "en-US" }`.

## JSON'dan bir tat

Paylaşılan bir REST kaynağı, iki global filtre, bir KPI, bir grafik ve gruplu bir tablo içeren
dashboard:

```json
{
  "type": "dashboard",
  "columns": 12,
  "datasources": {
    "satis": {
      "type": "rest",
      "url": "/api/sales",
      "pagination": { "mode": "all", "pageSize": 500 },
      "mapping": { "items": "data.items", "total": "data.total" }
    }
  },
  "filters": [
    { "field": "date", "label": "Tarih", "type": "daterange", "default": "thisYear" },
    {
      "field": "region",
      "label": "Bölge",
      "optionsFrom": { "datasource": "satis", "field": "region" }
    }
  ],
  "widgets": [
    {
      "x": 0,
      "y": 0,
      "w": 3,
      "h": 2,
      "component": {
        "type": "stat",
        "datasource": "satis",
        "field": "amount",
        "fn": "sum",
        "format": "currency:TRY"
      }
    },
    {
      "x": 3,
      "y": 0,
      "w": 9,
      "h": 4,
      "component": {
        "type": "chart",
        "chart": "area",
        "datasource": "satis",
        "xField": "month",
        "yField": "amount"
      }
    },
    {
      "x": 0,
      "y": 4,
      "w": 12,
      "h": 6,
      "component": {
        "type": "table",
        "datasource": "satis",
        "groupBy": "region",
        "columns": [
          { "field": "date", "format": "date" },
          { "field": "customer" },
          { "field": "amount", "format": "currency:TRY" }
        ]
      }
    }
  ]
}
```

Her örnek sayfası aynı kartı JSON, düz HTML, React ve Vue kodu olarak kopyalamaya hazır gösterir:
[examples/](https://viz.codlook.com/examples/).
[Playground](https://viz.codlook.com/docs/#/playground) herhangi bir JSON'u canlı çizer; belge
portalında her bileşen için şemadan üretilen API referansı vardır.

## Kurulum

| Yol                                          | Açıklama                                                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/` + `vendor/` kopyala                   | Okunabilir kaynak, hiçbir araç gerekmez; her statik sunucuda çalışır                                                           |
| Git / GitHub sürümü                          | `git clone https://github.com/codlook/viz.git` veya sürüm arşivi (`codlook-viz-x.y.z.tgz`): `src/`, `vendor/`, `dist/`         |
| `dist/codlook-viz/esm/index.js`              | Minified, kod bölmeli ESM; `deno task build` üretir, her sürümde gelir                                                         |
| `dist/codlook-viz/bundle/codlook-viz.min.js` | Tek dosya ESM                                                                                                                  |
| npm                                          | Henüz yayınlanmadı; paket hazır (`package.json`, `deno task pack`). İlk npm yayınından sonra `npm install codlook-viz` çalışır |

`dist/integrity.json` dağıtılan her dosya için SRI `sha384` özeti taşır. Ayrıntı ve CDN kullanımı:
[docs/guides/installation.md](docs/guides/installation.md). Bilinçli olarak CommonJS derlemesi yok:
kütüphane DOM ister; saf katmanlar (ifadeler, veri hattı, finans) Deno altında çalışır ve orada test
edilir.

**Framework'ler.** Kütüphane framework-bağımsız ESM'dir.
[docs/guides/frameworks.md](docs/guides/frameworks.md) React, Vue, Svelte, Angular, Web Components,
Vite / webpack ve SSR (Next.js, Nuxt, SvelteKit) kullanımını anlatır. ASP.NET, Spring, Laravel gibi
sunucu yığınlarının yalnızca JSON'u ve veriyi sunması yeterlidir; Flutter ve diğer native kabuklar
sayfayı WebView içinde gömer.

## Ekran görüntüleri

| Grafikler                                                                                        | DataGrid                                                                                            | Designer                                                                                            |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [![Grafikler](docs/assets/screenshots/charts.png)](https://viz.codlook.com/examples/charts.html) | [![DataGrid](docs/assets/screenshots/datagrid.png)](https://viz.codlook.com/examples/datagrid.html) | [![Designer](docs/assets/screenshots/designer.png)](https://viz.codlook.com/examples/designer.html) |

| Haritalar                                                                                    | Raporlar                                                                                          | Belge portalı                                                                  |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [![Haritalar](docs/assets/screenshots/maps.png)](https://viz.codlook.com/examples/maps.html) | [![Raporlar](docs/assets/screenshots/reports.png)](https://viz.codlook.com/examples/reports.html) | [![Belgeler](docs/assets/screenshots/docs.png)](https://viz.codlook.com/docs/) |

## Yapay zekâ ajanları için

[skills/codlook-viz/SKILL.md](skills/codlook-viz/SKILL.md), Claude Code, Claude.ai ve diğer skill
destekli asistanlara Codlook VIZ spec'lerini yazmayı ve doğrulamayı öğreten bir
[Agent Skill](https://agentskills.io) dosyasıdır: bileşen özetleri, veri kaynakları, raporlar,
ifadeler, framework örnekleri ve spec dosyalarını gerçek şemalarla doğrulayan bir Deno betiği
(`scripts/check-spec.js`). `skills/codlook-viz` klasörünü projenizin skill dizinine (Claude Code
için `.claude/skills/`) kopyalayın ya da depodan kurun.

## Geliştirme

Yalnızca [Deno](https://deno.com) 2.x gerekir (tek ikili; geliştirme sunucusu, testler, lint, tip
denetimi ve derleme için). Kütüphanenin kendisi Deno'ya bağımlı değildir.

```
deno task serve          # http://127.0.0.1:4173/ – açılış sayfası, belgeler, örnekler, testler, benchmark
deno task ci             # fmt + lint + sıkı JSDoc tip denetimi + Deno testleri + vendor kilidi + boyut bütçesi
deno task test:browser   # headless Chromium'da tarayıcı paketi (birim, entegrasyon, e2e, güvenlik, görsel)
deno task i18n           # site çevirileri: dil başına eksik / kullanılmayan girdiler
deno task build          # dist/: minified ESM, tek paket, vendor kopyası, .d.ts, SRI manifesti
deno task release:check  # sürüm / export / changelog / integrity tutarlılığı
```

Test paketi (271 Deno + 365 tarayıcı testi), benchmark sayfaları ve modüllerin birbirine uzanmasını
engelleyen mimari testi depodadır. Bkz. [CONTRIBUTING.md](CONTRIBUTING.md),
[ARCHITECTURE.md](ARCHITECTURE.md) (tasarım kararları), [SECURITY.md](SECURITY.md),
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [TECHNOLOGY-RESEARCH.md](TECHNOLOGY-RESEARCH.md)
(teknoloji karşılaştırması) ve [LICENSE-AUDIT.md](LICENSE-AUDIT.md). Her fazın geliştirme raporu
`reports/` altındadır.

## Durum

**0.2.0** – 0.1.0'ın üzerine pivot tablo, şemadan üretilen TypeScript spec tipleri ve eklenti
rehberi eklendi; 0.1.0 ile 12 fazın tamamı (Core, Chart Engine, DataGrid, Financial Engine, Report
Engine, Map Engine, DataSource & Dashboard, Designer, Documentation, Testing & Optimization,
Release) tamamlanmıştı. O günden bu yana: parametre ve alt raporlu bantlı rapor motoru, Designer
bant düzenleyici, dosya / OData kaynakları, DOCX / PNG dışa aktarma, barkod, çok dilli site ve
arayüz. Tam liste: [CHANGELOG.md](CHANGELOG.md) · [Sürüm notları](RELEASE-NOTES.md) ·
[Yol haritası](ROADMAP.md).

## Lisans

MIT. Üçüncü parti kütüphaneler kendi lisanslarını korur (Apache-2.0, BSD-2-Clause, MIT, OFL-1.1);
[LICENSE-AUDIT.md](LICENSE-AUDIT.md) içinde listelenir ve `vendor/` altında gelir.
