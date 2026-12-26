# Codlook VIZ Mimarisi

Codlook VIZ, JSON tanımlarıyla çalışan, açık kaynaklı (MIT), tarayıcı-native bir Raporlama, BI ve Veri
Görselleştirme motorudur. Bu belge mimari kararları, modül sınırlarını ve bunların gerekçelerini
kaydeder. Teknoloji karşılaştırması için TECHNOLOGY-RESEARCH.md, lisans ayrıntıları için
LICENSE-AUDIT.md okunmalıdır.

## 1. Tasarım İlkeleri

1. **Sıfır derleme.** Kaynak kod tarayıcının doğrudan çalıştırdığı ES modülleridir. Hiçbir bundler,
   transpiler veya Node.js gerekmez.
2. **JSON birinci sınıftır.** Her bileşen bir JSON tanımıyla oluşturulur; programatik API JSON
   tanımının üzerindeki ince bir katmandır.
3. **Veri ve görünüm ayrıdır.** Filtreleme, sıralama, gruplama, toplam ve hesaplanmış alanlar
   Core'daki tek bir veri hattında yapılır; grafik, tablo, harita ve rapor bu hattı paylaşır.
4. **Para `Number` değildir.** Finansal alanlar decimal aritmetiğiyle işlenir; görsel formatlama
   hesaptan ayrıdır.
5. **Güvenli varsayılanlar.** `eval`/`Function` yoktur; ifadeler kendi parser'ımızla yorumlanır.
   HTML çıktısı temizlenir, URL'ler doğrulanır, prototype pollution engellenir.
6. **Tembel yükleme.** Ağır bağımlılıklar (ECharts, Leaflet, ExcelJS, pdfmake) yalnızca ilgili
   bileşen ilk kez kullanıldığında dinamik `import()` ile yüklenir.
7. **Hatalar sessizce yutulmaz.** Geçersiz tanım `render` çağrısında fırlatılır; çalışma zamanı
   hataları hem görünür hata kutusu olarak çizilir hem `error` olayı olarak yayınlanır.

## 2. Modüller ve Sorumluluklar

```text
src/
├── core/        Şema doğrulama, bileşen kayıt defteri, render yaşam döngüsü, olay sistemi,
│                ifade motoru, veri hattı (filter/sort/group/aggregate/compute), formatlama,
│                tema uygulama, HTML/URL güvenliği, hata tipleri, sürüm/migrasyon.
├── charts/      JSON grafik tanımı -> ECharts option dönüşümü, etkileşimler, export.
├── datagrid/    Sanal kaydırmalı tablo, kolon yönetimi, seçim, düzenleme, finansal kolonlar; pivot bileşeni.
├── maps/        Sağlayıcı bağımsız harita modeli; Leaflet ve ECharts geo adaptörleri; Türkiye il sınırları.
├── datasource/  rest, graphql, websocket adaptörleri; ortak http (auth, retry, eşleme, önbellek) ve paging.
├── dashboard/   Grid yerleşim motoru, filtre çubuğu modeli ve dashboard bileşeni.
├── finance/     decimal.js tabanlı para aritmetiği, KDV, iskonto, kur, bakiye, faiz, yaşlandırma.
├── reports/     Rapor şeması, sayfa düzeni, başlık/altlık, gruplama, alt toplam, print görünümü.
├── dashboard/   Grid yerleşimi, widget yönetimi, global filtreler, çapraz filtreleme, kaydet/yükle.
├── datasource/  static, rest, graphql, websocket adaptörleri; sayfalama, iptal, yeniden deneme, eşleme.
├── export/      csv, json, html, xlsx (ExcelJS), pdf (pdfmake + print), docx (docx), png (html2canvas, ECharts).
├── themes/      light, dark, corporate, financial, minimal, modern; CSS değişkenleri.
├── barcode/     1D barkod (JsBarcode) ve QR (qrcode-svg) bileşeni; SVG çizim, PNG dışa aktarım modeli.
├── designer/    Görsel tasarımcı: değişmez belge modeli, geri al/yinele, şema→form, kütüphane, tuval; çıktısı Core'un çalıştırdığı JSON'dur.
└── index.js     Şemsiye giriş: Core'u dışa aktarır ve tüm bileşen türlerini tembel yükleyici
                 olarak kaydeder.
```

Bağımlılık yönü tek taraflıdır: her modül yalnızca `core/`'a ve kendi vendor kütüphanesine bağımlı
olabilir. `core/` hiçbir başka modüle bağımlı değildir ve vendor bağımlılığı yoktur. `reports/`,
`dashboard/` ve `export/` diğer bileşenleri yalnızca kayıt defteri üzerinden tür adıyla kullanır,
doğrudan import etmez.

## 3. Çalışma Zamanı Akışı

```text
Codlook VIZ.render(target, spec, options)
  1. migrate(spec)            sürüm alanına göre eski tanımları güncel şemaya taşır
  2. validate(spec)           JSON Schema alt kümesiyle doğrular; hata -> CodlookVizError (path ile)
  3. applyDefaults(spec)      şemadaki default değerleri doldurur
  4. createContext()          olay veriyolu, tema, filtre durumu, paylaşılan veri kaynakları, locale
  5. resolveDataSource()      datasource adaptörü veriyi getirir (iptal edilebilir)
  6. pipeline(rows, spec)     compute -> filter -> sort -> group -> aggregate -> page
  7. registry.create(type)    bileşen fabrikası (gerekirse vendor modülünü dinamik yükler)
  8. instance.mount(el)       DOM'a bağlanır, ResizeObserver ile responsive
  9. handle                   { update(spec), setData(rows), setFilter(), export(), destroy() }
```

Bileşen arayüzü:

```js
/** @typedef {{ mount(el: HTMLElement): void|Promise<void>, update(spec: object, rows?: object[]): void, resize?(): void, destroy(): void, export?(format: string, opts?: object): Promise<Blob|string> }} ComponentInstance */
registerComponent("chart", {
  schema,
  create(ctx, spec) {
    return instance;
  },
});
```

## 4. JSON Tanımı

Kök tanım her zaman `type` taşır. Ortak alanlar: `version` (varsayılan 1), `id`, `title`,
`datasource`, `data`, `filters`, `sort`, `groupBy`, `computed`, `theme`, `locale`, `visible`
(koşullu ifade).

```json
{
  "version": 1,
  "type": "chart",
  "chart": "bar",
  "title": "Satış Analizi",
  "data": [{ "month": "Ocak", "sales": 12000 }],
  "xField": "month",
  "yField": "sales",
  "format": { "sales": { "type": "currency", "currency": "TRY" } }
}
```

Konteyner türleri (`report`, `dashboard`, `row`, `column`) `components` dizisi taşır. Bileşenler
arası veri paylaşımı adlandırılmış veri kaynaklarıyla yapılır: `"datasource": { "ref": "sales" }`.

Şema sürümleme kuralı: alan eklemek sürüm artırmaz; alan kaldırmak veya anlamını değiştirmek
`version` artırır ve `core/migrate.js` içinde dönüşüm yazılır.

## 5. İfade Motoru

`{{ }}` içindeki şablonlar ve `computed`, `visible`, `filters` içindeki ifadeler kendi tokenizer +
Pratt parser'ımızla AST'ye dönüştürülür ve yorumlanır.

- Desteklenen: sayılar, dizeler, mantıksal değerler, `null`, alan erişimi (`row.total`,
  `filters.startDate`), aritmetik, karşılaştırma, mantıksal operatörler, üçlü operatör, beyaz
  listeli fonksiyon çağrıları.
- Yasak: atama, `new`, `this`, `__proto__`, `constructor`, `prototype`, dizi/nesne literalleri
  dışında herhangi bir yapı, kullanıcı tanımlı fonksiyon.
- Fonksiyonlar bir kayıt defterinden gelir; uygulama kendi güvenli fonksiyonlarını ekleyebilir.
- Alan erişimi `Object.hasOwn` ile sınırlıdır; prototip zincirine erişilemez.

## 6. Veri Hattı

Saf fonksiyonlar: `compute`, `filter`, `sort`, `group`, `aggregate`, `page`, `pivot`. Her biri satır
dizisi alır ve yeni dizi döndürür; girdi değiştirilmez. `pivot(rows, spec)` satır × sütun
boyutlarını tek `group()` geçişiyle kurar ve `{ columns, rows, totals }` döndürür; `pivot` bileşeni
(`datagrid/pivot.js`) bu sonucu türetilmiş bir tablo spec'iyle DataGrid'e verir, böylece sanal
kaydırma, sıralama, CSV ve rapor çıktısı ek kod olmadan çalışır.

Toplama fonksiyonları (`sum`, `avg`, `min`, `max`, `count`, `countDistinct`, `first`, `last`) bir
kayıt defterindedir. Core'daki varsayılanlar `Number` kullanır. `finance/` modülü import edildiğinde
`sum` ve `avg` decimal sürümleriyle değiştirilir ve kolon düzeyinde `precision`/`rounding`
uygulanır. Böylece finans modülü kullanılmayan basit dashboard'larda 128 KB decimal.js yüklenmez.

Büyük veri: 100.000+ satırda gruplama tek geçişli `Map` tabanlıdır; sıralama kararlı
`Array.prototype.sort` ile ön hesaplanmış anahtar dizileri üzerinden yapılır; 1 milyon satır işleme
senaryosu için Web Worker sarmalayıcısı Faz 11'de ölçümle eklenir.

## 7. Veri Kaynakları

Adaptör arayüzü:
`fetch({ spec, scope, signal, ctx }) -> Promise<{ rows, total?, cursor?, page?, pageCount?, hasMore?, raw? }>`;
canlı kaynaklar için `subscribe(request, onData, onError) -> unsubscribe`.
`RenderContext.resolveData(spec, signal, extra)` adlandırılmış kaynakları paylaşır ve `extra` (ör.
`query`: sayfa/sıralama/arama durumu) ile enterpolasyon kapsamını genişletir;
`RenderContext.subscribe()` adaptörün `subscribe`'ını ya da `refresh` ms yoklamasını bağlar. Bileşen
tarafında `Component.refetch()` ve `setData(rows, meta)`; datasource'u `filters.` ile şablonlanmış
bileşenler filtre değişiminde yeniden çeker. Ortak parçalar `src/datasource/http.js` (URL, auth,
timeout+retry, eşleme, tekilleştirme, TTL önbellek) ve `paging.js` (client/all/server döngüsü).

- `static`: tanımdaki `data`.
- `rest`: method, url, params, headers, body (`json`/`form`/`text`), `auth` (render seçeneklerindeki
  sağlayıcı: `bearer`, `apiKey` (header/query), `basic`, `custom`, fonksiyon, adlandırılmış harita),
  pagination (`page`/`offset`/`cursor` × `client`/`all`/`server`; sunucu modunda
  `sortParam`/`searchParam`/`filterParams`), timeout, retry (üstel geri çekilme, `Retry-After`,
  yalnızca idempotent metotlar), `cache` (TTL) ve eş zamanlı istek tekilleştirme, mapping (`items`,
  `total`, `cursor`, `hasMore`, `fields`, `transform`; `a.b[].c` düzleştirme), `responseType`
  json/text/csv.
- `graphql`: query/mutation, variables, operationName, headers, `errors` → hata (`allowPartial` ile
  kısmi veri), Relay `connection` eşlemesi (otomatik tanınır), imleç/offset/sayfa sayfalama
  değişkenlerle; mutation'lar yeniden denenmez ve önbelleğe girmez.
- `websocket`: canlı akış, `append`/`replace`/`upsert(key)` modu, `maxRows`, `throttle` ile toplu
  güncelleme, `send` açılış mesajı, `eventField`/`eventFilter`, üstel geri çekilmeli yeniden
  bağlanma; `fetch` yalnızca `initial` satırları döndürür.
- Herhangi bir kaynakta `refresh: ms` → yoklama.

Güvenlik: Token'lar JSON tanımına değil `render` seçeneklerine (`auth` sağlayıcı fonksiyonu)
verilir. URL'ler `http(s)` veya aynı kökenli göreli yol olmak zorundadır. İstek `AbortController`
ile iptal edilebilir; aynı anahtarlı eş zamanlı istekler tekilleştirilir.

### 7.1 Dashboard

`dashboard` bileşeni (`src/dashboard/`): `layout.js` saf grid matematiği (otomatik yerleştirme,
çarpışma itme, yerçekimi `compact`, `moveWidget`/`resizeWidget`, duyarlı `scaleLayout`,
(de)serileştirme, şablon birleştirme), `filters.js` filtre çubuğu modeli (varsayılanlar, tarih ön
ayarları, seçenekler, chip'ler, enjekte edilen ifade filtreleri, çapraz filtre yaması),
`component.js` DOM/olay yapıştırıcısı. Global filtreler iki yoldan çalışır: her bileşenin
pipeline'ına `isEmpty(filters.x) || !in("x", keys(row)) || …` biçiminde alan-duyarlı ifade
filtreleri enjekte edilir (satırında alan olmayan bileşen etkilenmez), datasource parametrelerinde
`{{ filters.x }}` kullanan bileşenler ise yeniden çeker. Yerleşim `localStorage`/`sessionStorage`'da
sayfa başına saklanır; JSON export mevcut yerleşimi spec'e gömer.

### 7.2 Designer

`designer` bileşeni (`src/designer/`) üç katmandan oluşur: `model.js` (saf, değişmez spec ağacı
işlemleri; düğümler yol dizileriyle adreslenir, güncellemeler yol boyunca kopyalar ve kardeşleri
paylaşır, böylece tuval değişmeyen yaprakları kimlikle tanıyıp yeniden kullanır), `forms.js` +
`library.js` + `data.js` (bileşen JSON şemasından özellik formu, palet girişleri, alan çıkarımı;
tamamı saf ve Deno'da test edilir) ve `component.js` (DOM). Tuval diğer bileşenlere yalnızca
`render()` ile erişir: rapor/bileşen belgelerinde her yaprak kendi `render()` çağrısıyla çizilir ve
üzerine tıklamayı yakalayan şeffaf bir örtü konur; dashboard belgelerinde dashboard bileşeninin
kendi düzenleme modu tuval olur ve `layout` olayı belgeye geri yazılır. Özellik paneli
`peekComponent(type).schema`'dan (tembel bileşenler için `resolveComponent` sonrası) üretilir; ortak
alanlar `BASE_SCHEMA`'dan, widget/sayfa/rapor bölümü alanları sabit listelerden gelir. JSON editörü
yalnızca `BASE_SCHEMA` + bileşen şemasını geçen belgeleri kabul eder. Designer çıktısı her zaman
doğrudan `render()`'a verilebilen spec'tir; kimlik bilgileri JSON'a yazılmaz.

## 8. Tema Motoru

Temalar `--cv-*` ön ekli CSS değişkenleridir ve kök elemana `data-cv-theme` niteliğiyle uygulanır.
Bir tema JSON'u (`colors`, `typography`, `spacing`, `radius`, `shadows`, `chart.palette`, `table`,
`report`) CSS değişkenlerine ve ECharts tema nesnesine dönüştürülür. Kullanıcı kendi temasını
`registerTheme(name, json)` ile ekler.

## 9. Güvenlik Modeli

- Güvenilir girdi: uygulama geliştiricisinin yazdığı JSON tanımı.
- Güvenilmez girdi: veri kaynağından gelen satır değerleri ve son kullanıcı filtre girdileri.
- Satır değerleri her zaman `textContent` ile yazılır. `html` bileşeni ve `format: "html"` kolonları
  DOMParser tabanlı beyaz liste temizleyicisinden geçer (`<script>`, olay nitelikleri, `javascript:`
  URL'leri atılır).
- JSON tanımı `JSON.parse` sonrası `__proto__`/`constructor`/`prototype` anahtarları için taranır ve
  reddedilir.
- Harici kaynaklara gidiş yalnızca `datasource` üzerinden olur; `img`/`link` URL'leri doğrulanır.
- CSP: `unsafe-eval` gerekmez. Stil enjeksiyonu için `nonce` seçeneği desteklenir.

## 10. Performans Stratejisi

- Modül başına ayrı ESM dosyası ve dinamik import: kullanılmayan motor yüklenmez.
- DataGrid: yalnızca görünür satırlar DOM'dadır (sanal kaydırma), kolon sanallaştırma 50+ kolonda
  devreye girer.
- Grafik: ECharts `large` modu ve LTTB örnekleme 10.000+ noktada otomatik açılır.
- Harita: 1.000+ marker'da kümeleme otomatik açılır; 10.000+ için Canvas renderer.
- Veri hattı sonuçları `(spec, rows)` anahtarıyla memoize edilir.
- İfade değerlendirme: satır kapsamı kopyalanmaz; `layeredScope` ile `[satır, kapsam]` zinciri
  aranır (`SCOPE_LAYERS`). Filtreler ifadeyi bir kez derler, karşılaştırma değerini önceden katlar.
- Sıralama: kolon başına anahtar dizisi + indeks dizisi sıralanır, satır sarmalayıcı nesne
  üretilmez. Toplayıcılar tek geçişlidir; alan sütunları toplayıcılar arasında paylaşılır (Decimal
  toplayıcılar dâhil).
- Paylaşımlı istekler: adlandırılmış kaynaklar bileşen başına değil istek başına çekilir; her
  bileşen kendi `AbortSignal`'ı ile katılır (`core/shared.js`), istek yalnızca son katılımcı
  ayrılınca iptal edilir. Önbellek temizleme `core/cache.js` kayıt defteri üzerinden motorlar arası
  bağımlılık olmadan yapılır.
- Ölçüm: `benchmarks/` altındaki tarayıcı sayfaları `performance.now()` ve `performance.memory`
  (varsa) ile gerçek değer üretir; `benchmarks/index.html` tümünü koşturup Markdown/JSON üretir,
  sonuçlar `reports/BENCHMARKS.md` içindedir. Tahmini değer yayınlanmaz.
- Web Worker: PHASE 11 ölçümlerine göre 100k satırda tam hat 130 ms; worker yalnızca 1M satırlık
  etkileşimli senaryoda gerekçelidir ve structured clone maliyeti ölçülmeden eklenmemiştir.

## 11. Test Stratejisi

- `tests/harness.js`: ortam algılayan küçük test çerçevesi. Deno'da `Deno.test`'e, tarayıcıda DOM
  raporlayıcısına bağlanır.
- Saf mantık testleri (core, finance, datasource eşleme, export csv/json) her iki ortamda koşar.
- DOM testleri (`test.browser`) yalnızca `tests/index.html` içinde koşar.
- Güvenlik testleri (`tests/security/`): XSS korpusu canary ile her veri girişinden (sanitizer,
  text, html, stat, table, chart tooltip, report HTML export, dashboard) geçirilir; ifade kaçışları,
  URL şemaları, prototip kirliliği, bozuk JSON; `deno task audit` vendor paketlerini OSV
  veritabanına sorar.
- Entegrasyon ve uçtan uca (`tests/integration/`): sahte API üzerinden REST/GraphQL → bileşenler →
  export; designer → belge → rapor → PDF/XLSX. Export'lar gerçekten ayrıştırılır (PDF başlığı,
  ExcelJS ile geri okuma).
- Görsel regresyon (`tests/visual/`): grafikler gerçek PNG export'unun 32×18 gri küçük resmiyle
  (toleranslı), tablo/dashboard/rapor normalize DOM yapı özetinin FNV-1a hash'iyle (tam eşleşme)
  `baselines.js` ile karşılaştırılır; `?visual=record` ile baseline yenilenir.
- Mimari testi (`tests/core/architecture.test.js`): modül sınırları, dinamik import'lar, yasak
  API'ler ve bileşen şema/açıklama zorunluluğu kodla denetlenir.
- Kapsam: `deno task coverage` (yalnızca Deno'da koşan testler; DOM katmanının kapsamı tarayıcı
  paketinde ölçülmez).
- CI: GitHub Actions üzerinde Deno kurularak `deno task ci` (fmt kontrolü, lint, check, test,
  vendor:verify, size).

## 12. Dokümantasyon Portalı

`docs/` derlemesiz bir statik sitedir ve kütüphanenin kendisiyle inşa edilir: kabuk ve makale DOM'u
`core/dom.js`'in `el()` yardımcısıyla kurulur (`innerHTML` kullanılmaz), API referansı tabloları
`table` bileşenine verilen şema satırlarıdır, sürüm bilgisi `stat`, galeri `row`+`html` (sanitize
edilmiş), Playground'un tasarım modu `designer` bileşenidir. `docs/assets/markdown.js` Markdown'ı
DOM'suz bir blok AST'sine çevirir (Deno'da test edilir), `md-dom.js` bu AST'yi güvenli DOM'a
dönüştürür; portal özel çitleri (`json live`, `cv-schema`, `cv-components`, `cv-include`,
`cv-vendors`, `cv-gallery`, `cv-version`) `codeBlock` kancasıyla ele alır. Sayfalar
`docs/guides/*.md`'den, Changelog/Roadmap/Katkı/Mimari ise kök dosyalardan yüklenir (tek kaynak).
`tests/docs/content.test.js` her JSON örneğini gerçek bileşen şemalarına karşı (iç içe bileşenler ve
bilinmeyen anahtarlar dâhil) doğrular; dokümantasyon kütüphanenin yapamadığı bir şeyi gösteremez.

## 13. Dağıtım

- Üç kullanım biçimi, tek kaynak: kaynak ESM (`src/`), `deno task build` ile üretilen minified kod
  bölmeli ESM (`dist/codlook-viz/esm/`, motorlar ayrı parçalar) ve tek dosya
  (`dist/codlook-viz/bundle/codlook-viz.min.js`). Bundle'ların dizin derinliği `src/<motor>/` ile aynı
  tutulur; böylece `core/vendor.js` içindeki `../../vendor/` yolu `dist/vendor/`'a çözülür ve
  `setVendorBase()` gerekmez.
- Tip bildirimleri JSDoc'tan üretilir (`dist/types/`, tsc `emitDeclarationOnly`; TypeScript yalnızca
  derleme zamanı aracıdır, dağıtılmaz). Bileşen bazında spec tipleri (`ChartSpec`, `PivotSpec`, …,
  `CodlookVizSpec`) çalışma zamanının JSON şemalarından üretilir (`scripts/types-from-schema.js` →
  `dist/types/specs.d.ts`) ve build sırasında `tsc --strict` ile örnek spec'lere karşı denetlenir;
  şema tek doğruluk kaynağıdır, el yazısı tip sapamaz. `package.json` `exports` her alt yol için
  `types` + `default` verir; `./export`/`./themes` gibi var olmayan girişler bulunmaz
  (`release:check` doğrular).
- Bütünlük: `dist/integrity.json` her dist dosyası için SRI `sha384` ve ham/gzip boyut tutar; vendor
  dosyaları ayrıca `vendor/MANIFEST.lock.json` SHA-256 kilidiyle doğrulanır.
- CommonJS/Node derlemesi bilinçli olarak yoktur: kütüphane DOM gerektirir; saf katmanlar Deno'da
  çalışır ve test edilir.
- Sürüm akışı: Semantic Versioning; `package.json`, `deno.json` ve `VERSION` aynı değerde
  (`release:check`), `CHANGELOG.md` `[x.y.z]` bölümü ve `RELEASE-NOTES.md`; `v*` etiketi
  `release.yml` iş akışını tetikler (ci, headless tarayıcı testleri, audit, build, pack, GitHub
  Release). npm tarball `deno task pack` ile npm'siz üretilir; `npm publish` `prepack` ile build'i
  çalıştırır.
- CDN: paketin `dist/` klasörü olduğu gibi yayınlanır (örn.
  `https://cdn.jsdelivr.net/npm/codlook-viz@0.2.0/dist/codlook-viz/esm/index.js`).

## 14. Karar Kayıtları (ADR)

| #  | Karar                                                                                       | Gerekçe                                                                                          | Alternatif                    |
| -- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------- |
| 1  | Tarayıcı-native ESM, Node yok                                                               | Proje sahibi tercihi; kurulum sürtünmesi sıfır                                                   | Vite + TypeScript             |
| 2  | JSDoc ile tip güvenliği, `deno check`                                                       | `.ts` tarayıcıda çalışmaz                                                                        | TypeScript                    |
| 3  | Vendor klasörü, göreli import                                                               | Import map zorunluluğu olmadan her yerde çalışır; sürüm sabitlenir                               | Bare specifier + import map   |
| 4  | Kendi şema doğrulayıcı                                                                      | Ajv `new Function` kullanır (CSP), 100 KB+                                                       | Ajv                           |
| 5  | Kendi ifade motoru                                                                          | Güvenlik ve CSP                                                                                  | jsep, expr-eval               |
| 6  | ECharts tek grafik motoru                                                                   | 17 tür + finansal işaretler tek pakette                                                          | Chart.js + eklentiler         |
| 7  | Kendi DataGrid                                                                              | Ortak veri hattı, finansal kolonlar, AG Grid'in ücretli sınırı                                   | Tabulator                     |
| 8  | Leaflet + ECharts geo                                                                       | Basit raster harita + tile'sız choropleth; saf model + adaptör arayüzü ile sağlayıcı değişebilir | MapLibre                      |
| 9  | decimal.js                                                                                  | Yuvarlama modları ve üs alma                                                                     | big.js                        |
| 10 | pdfmake + native print                                                                      | Bildirimsel PDF, sayfa başlık/altlık; print görünümü sıfır bağımlılık                            | jsPDF                         |
| 11 | ExcelJS                                                                                     | Hücre formatı ve formül korunur                                                                  | SheetJS CE                    |
| 12 | Decimal toplayıcılar finans modülünde                                                       | Finans kullanmayanlar 128 KB yüklemez                                                            | Core'da zorunlu decimal       |
| 13 | Kendi canvas ısı katmanı                                                                    | leaflet.heat ESM derlemesi bare `import "leaflet"` içeriyor (import map gerekir); ~120 satır     | leaflet.heat                  |
| 14 | Türkiye il GeoJSON vendor'da sabit (Apache-2.0), türetilmiş 4 ondalık kopya `src/maps/data` | Çevrimdışı choropleth, 116 KB                                                                    | Natural Earth 10m (çok büyük) |
