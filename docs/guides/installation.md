# Kurulum

Codlook Chart derleme gerektirmeyen ES modüllerinden oluşur. Kurulum, dosyaları projenize kopyalayıp bir
statik sunucudan sunmaktan ibarettir; paket yöneticisi, bundler veya Node.js gerekmez.

## Gereksinimler

| Gereksinim                | Ayrıntı                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Tarayıcı                  | ES modülleri, `fetch`, `IntersectionObserver`, `ResizeObserver`, CSS `color-mix()` destekleyen güncel Chromium, Firefox ve Safari sürümleri |
| Sunucu                    | Herhangi bir statik dosya sunucusu (`file://` üzerinden modül yüklenemez)                                                                   |
| Geliştirme (isteğe bağlı) | Yalnızca test, lint, biçimlendirme ve tip denetimi için tek dosyalık [Deno](https://deno.com) ikilisi                                       |

## Dağıtım biçimleri

| Biçim                     | Yol                                              | Ne zaman                                                                                                                |
| ------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Kaynak ES modülleri       | `src/index.js` (+ `vendor/`)                     | Geliştirme, okunabilir kaynak, kendi bundler'ınız                                                                       |
| Minified, kod bölmeli ESM | `dist/codlook-chart/esm/index.js` (+ `dist/vendor/`) | Üretim; motorlar ayrı parçalar olarak tembel yüklenir (~128 KB gzip tümü)                                               |
| Tek dosya ESM             | `dist/codlook-chart/bundle/codlook-chart.min.js`         | Tek istek isteyen sayfalar (~118 KB gzip; vendor yine tembel)                                                           |
| TypeScript bildirimleri   | `dist/types/**/*.d.ts`                           | Editör desteği; `package.json` `exports` `types` alanlarıyla otomatik çözülür                                           |
| Spec tipleri              | `dist/types/specs.d.ts`                          | JSON şemalarından üretilir: `ChartSpec`, `TableSpec`, `PivotSpec`, …, `CodlookChartSpec` birleşimi, `RestDataSourceSpec` … |
| Bütünlük                  | `dist/integrity.json`                            | Her dist dosyası için `sha384-…` SRI özeti ve ham/gzip boyut                                                            |

`dist/` depoda tutulmaz; `deno task build` ile üretilir ve sürüm arşivine (GitHub Release, npm
tarball) dâhil edilir. npm paketi (`npm install codlook-chart`; ilk npm yayınına kadar depodan veya
sürüm arşivinden kurun) `src/`, `dist/` ve `vendor/` dizinlerini birlikte getirir;
`import { render } from "codlook-chart"` kaynak ESM'i, `"codlook-chart/dist/codlook-chart/esm/index.js"`
minified parçaları işaret eder. CDN'den kullanırken paketin `dist/` klasörünü olduğu gibi
yayınlayın; bundle'lar `dist/vendor/`'ı göreli yolla bulur.

TypeScript ile spec'leri daraltmak için:

```ts
import { render } from "codlook-chart";
import type { CodlookChartSpec, PivotSpec } from "codlook-chart";

const spec: PivotSpec = { type: "pivot", rows: "bolge", values: [{ field: "tutar", fn: "sum" }] };
const specs: CodlookChartSpec[] = [spec];
render(document.getElementById("app")!, specs[0]);
```

```html
<script type="module">
import { render } from "https://cdn.example.com/codlook-chart@0.2.0/dist/codlook-chart/esm/index.js";
</script>
```

Codlook Chart bir tarayıcı kütüphanesidir: CommonJS/Node.js derlemesi bilerek sunulmaz (DOM gerekir);
saf katmanlar (ifade motoru, veri hattı, finans) Deno altında çalışır ve test edilir.

## Dosyaları alın

Depoyu klonlayın ya da arşivi açın; `src/` ve `vendor/` dizinlerini birlikte yayınlayın. `vendor/`
altındaki üçüncü parti kütüphaneler (ECharts, Leaflet, decimal.js, ExcelJS, pdfmake) yalnızca ilgili
bileşen kullanıldığında tembel olarak yüklenir ve `vendor/MANIFEST.lock.json` içindeki SHA-256
özetleriyle kilitlidir.

```cc-vendors
```

```sh
# Depoyu alın ve yerel sunucuyu başlatın (http://localhost:4173)
git clone https://example.com/codlook-chart.git
cd codlook-chart
deno task serve
```

`deno task serve`, depo kökünü sunar ve `examples/`, `docs/`, `tests/` sayfalarını erişilebilir
kılar. Kendi sunucunuzu kullanıyorsanız `.js` dosyalarının `text/javascript`, `.json` dosyalarının
`application/json` içerik türüyle sunulduğundan emin olun.

## Projenize ekleyin

```html
<div id="app"></div>
<script type="module">
import { render } from "./codlook-chart/src/index.js";

render("#app", {
  type: "chart",
  chart: "line",
  data: [{ ay: "Ocak", tutar: 10 }, { ay: "Şubat", tutar: 14 }],
  xField: "ay",
  yField: "tutar",
});
</script>
```

`src/index.js` çatı giriş noktasıdır: Core API'yi dışa aktarır ve her motoru **tembel bileşen**
olarak kaydeder. `type: "chart"` içeren ilk tanım çizildiğinde Chart Engine ve ECharts yüklenir;
grafik kullanmayan bir sayfa bu dosyaları hiç indirmez.

### Yalnızca Core

Grafik, tablo veya harita gerekmiyorsa yalnızca çekirdeği içe aktarabilirsiniz:

```js
import { registerComponent, render } from "./codlook-chart/src/core/index.js";
```

Core; `stat`, `text`, `html`, `row`, `column` bileşenlerini, veri hattını, ifade motorunu, tema
motorunu ve şema doğrulamayı içerir.

### Vendor konumu

`vendor/` dizinini `src/` ile aynı kökte tutamıyorsanız yolu kaydedin:

```js
import { setVendorBase } from "./codlook-chart/src/index.js";
setVendorBase("https://cdn.example.com/codlook-chart-vendor/");
```

## Kaynak boyutları

`deno task size` çıktısı (sıkıştırılmamış kaynak, KB):

| Modül      |   Ham | gzip | Ne zaman yüklenir                                               |
| ---------- | ----: | ---: | --------------------------------------------------------------- |
| core       | 158,8 | 52,9 | Her zaman                                                       |
| charts     |  59,3 | 16,6 | İlk `chart` (+ ECharts 1.095 KB)                                |
| datagrid   |  98,1 | 25,9 | İlk `table`                                                     |
| maps       |  81,0 | 25,2 | İlk `map` (+ Leaflet 429 KB)                                    |
| finance    |  58,8 | 19,4 | İlk finans fonksiyonu / Decimal toplayıcı (+ decimal.js 125 KB) |
| reports    |  71,1 | 22,9 | İlk `report` (PDF/Excel dışa aktarımda pdfmake / ExcelJS)       |
| dashboard  |  74,1 | 19,9 | İlk `dashboard`                                                 |
| datasource |  51,2 | 17,2 | İlk `rest` / `graphql` / `websocket` kaynağı                    |
| designer   | 168,1 | 43,8 | İlk `designer`                                                  |

Minified dağıtım (`deno task build`): kod bölmeli ESM toplam 378 KB ham / 127 KB gzip; tek dosya 377
KB / 118 KB gzip.

## İçerik Güvenliği Politikası (CSP)

Codlook Chart `eval` ve `new Function` kullanmaz; `unsafe-eval` gerekmez. Bileşen stilleri `<style>`
etiketleriyle enjekte edilir; sıkı bir `style-src` kullanıyorsanız `setStyleNonce("…")` ile nonce
verin.

```js
import { setStyleNonce } from "./codlook-chart/src/index.js";
setStyleNonce(document.querySelector("meta[name=csp-nonce]").content);
```

## Sürüm bilgisi

```cc-version
```

Kütüphane sürümü `VERSION` sabitinden, JSON spec sürümü `CURRENT_SPEC_VERSION` sabitinden okunur.
Spec sürümleri arasındaki geçişler için [Geçiş Rehberi](#/migration-guide)'ne bakın.

Sonraki adım: [Hızlı Başlangıç](#/quick-start).
