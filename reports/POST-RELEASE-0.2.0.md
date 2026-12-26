# 0.2.0 – Açık kaynak olgunluğu

Tarih: 25.12.2026 · Durum: tamamlandı · Önceki rapor: [PHASE-12.md](PHASE-12.md) · Sürüm notları:
[RELEASE-NOTES.md](../RELEASE-NOTES.md)

## 1. Amaç

0.1.0 etiketinden sonra kullanıcı geri bildirimi: proje "gerçek bir açık kaynak rakip" olmalı.
PHASE-12 §8'in sonunda rakiplere göre eksik sayılan maddelerden kütüphanenin kapsamına girenler bu
turda kapatıldı: **pivot tablo**, **bileşen bazında TypeScript spec tipleri** ve **eklenti API'si
belgesi**. Bilinçli olarak dışarıda bırakılanlar: SQL/veritabanı bağlayıcıları ve sunucu tarafı
render (tarayıcı kütüphanesi), İngilizce dokümantasyon portalı (31 sayfa çeviri; yol haritasında).
GitHub'a gönderme adımları kullanıcının isteğiyle bu tura dâhil edilmedi.

## 2. Yapılan işler

### 2.1 Pivot tablo (`type: "pivot"`)

| Parça                                    | İçerik                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/data/pivot.js` (271 satır)     | Saf `pivot(rows, spec)`: satır boyutları × sütun boyutları × ölçüler. Tek `group()` geçişiyle ağaç kurulur, sütun anahtarları `Intl.Collator` ile sıralanır, `maxColumns` (varsayılan 100) aşıldığında `truncated` işaretlenir. Çıktı: `columns` (başlık, biçim, fn), `rows` (`r{i}`, `v{sütun}_{ölçü}`, `t_{ölçü}`, `__count`), `totals`, `columnKeys`. `dateUnit` ile tarih kovalama `group()`'tan gelir.                        |
| `src/datagrid/pivot.js` (115 satır)      | `PivotComponent extends DataGridComponent`: pivot öncesi `computed`/`filters`/`search` hattı, sonra `pivot()`, sonra türetilen tablo spec'i (`gridSpec`) ile DataGrid. Boyut kolonları sola sabit, değer kolonları sağa hizalı, toplanabilir ölçüler (`sum/count/min/max`) için genel toplam satırı, `avg` gibi ölçülerde toplam hücresi boş (ortalamaların ortalaması alınmaz). Bilinmeyen toplayıcı hata kutusu + `reportError`. |
| `src/datagrid/schema.js` → `pivotSchema` | `rows`, `values` zorunlu; `columns`, `format`, `rowTotals`, `columnTotals`, `totalsHeader`, `columnSort`, `maxColumns`, `separator`, `pinRows`, `blankZero` + tablo görünüm anahtarları (`virtual`, `striped`, `pagination`, …).                                                                                                                                                                                                   |
| Kayıt                                    | `src/index.js`: `registerLazyComponent("pivot", …)` – DataGrid parçasıyla aynı chunk'tan gelir, ek bundle maliyeti yok.                                                                                                                                                                                                                                                                                                            |
| Designer                                 | Palet girişi "Pivot tablo" (⊞, 12×6), `TYPE_LABELS.pivot`, özellik paneli ipuçları (`rows_pivot`, `columns_pivot`, `values_pivot`, …).                                                                                                                                                                                                                                                                                             |
| Dokümantasyon                            | `docs/guides/datagrid.md` "Pivot tablo" bölümü (canlı örnek + anahtar tablosu), portal galerisi `pivot` örneği, `examples/datagrid.html` ilk örnek pivot (hesap × şehir satırları, ay sütunları, borç toplamı), açılış sayfası "12 bileşen türü".                                                                                                                                                                                  |

Tasarım kararı: pivot ayrı bir motor değil, DataGrid'in üzerinde ince bir katman. Böylece sanal
kaydırma, sıralama, arama, kolon menüsü, CSV ve rapor dışa aktarımı (`exportModel`) sıfır ek kodla
çalışır; `tests/core/architecture.test.js` bağımlılık kuralı (modül yalnızca `core/` ve kendi
vendor'una bağlanır) korunur.

Dikkat çeken ayrıntılar:

- Finans modülü yüklüyken toplamlar `Decimal` döner; pivot testleri `Number(...)` ile karşılaştırır.
- `Handle.update()` spec'i **yamalar** (`{...eski, ...yeni}`); pivot testi filtrenin yürürlükte
  kaldığını varsayar. Bu, tüm bileşenlerle aynı davranıştır.
- DataGrid mount sırasında `applyData(this.rows)` çağırır; pivot bunu tanır (satırlar zaten
  pivotlanmış matris) ve ikinci kez pivotlamaz.

### 2.2 Şemadan üretilen TypeScript spec tipleri

`scripts/types-from-schema.js` (200 satır): çalışma zamanının doğrulamada kullandığı JSON şemaları
(`BASE_SCHEMA` + `listComponents()` üzerinden her bileşenin şeması + `rest`/`graphql`/`websocket`
veri kaynağı şemaları) TypeScript arayüzlerine çevrilir. Desteklenen şema lehçesi: `type`
(string/dizi), `enum`, `const`, `items`, `properties`, `required`, `default`, `description`,
`minimum`/`maximum`, `additionalProperties`, `oneOf`/`anyOf`/`allOf`. Çıktı `dist/types/specs.d.ts`
(914 satır, 16 arayüz): `BaseSpec`, `ChartSpec`, `TableSpec`, `PivotSpec`, …, `CodlookChartSpec`
birleşimi, `RestDataSourceSpec`, `GraphqlDataSourceSpec`, `WebsocketDataSourceSpec`,
`DataSourceSpec`. `deno task build` 4. adımda üretir, `dist/types/index.d.ts` sonuna
`export * from "./specs.js"` ekler ve geçici bir `probe.ts` dosyasını `tsc --noEmit --strict` ile
derleyerek üretilen tiplerin gerçek spec'leri kabul ettiğini kanıtlar. `release:check` dosyanın
varlığını şart koşar; `tests/dist/types.test.js` lehçe eşlemesini ve her bileşen için arayüz
üretildiğini denetler. Kullanım örneği `docs/guides/installation.md`'ye eklendi.

### 2.3 Eklenti rehberi

`docs/guides/plugins.md` (127 satır; portalda "Rehberler › Eklentiler"): `registerComponent` (özel
`Component` alt sınıfı, `renderContent`, `exportModel`), `registerLazyComponent`,
`registerDataSource` (`fetch` + `subscribe`), `registerFunction`, `registerAggregator`,
`registerTheme`, `registerMigration`, `registerCacheClearer`; güvenlik kuralları (giriş noktasından
içe aktar, kendi vendor'unu kendin yükle, `sanitizeHtml`/`assertRequestUrl`).
`tests/core/plugins.test.js` rehberdeki örneklerin aynısını çalıştırır: ifade fonksiyonu ve
toplayıcı spec'ten kullanılabilir, tema/veri kaynağı/bileşen kayıtları registry'de görünür, özel
bileşen `render()` ile veri hattı ve tema değişkeniyle çizilir. Örnek toplayıcı adı `medyan`:
`median` finans modülünün yerleşik Decimal toplayıcısıdır, aynı adla kayıt onu ezer (test sırasında
fark edildi).

### 2.4 Sürüm ve belgeler

`package.json`, `deno.json`, `VERSION` → 0.2.0; `CHANGELOG.md` `[0.2.0]`, `RELEASE-NOTES.md` 0.2.0
bölümü, `README.md`/`README.tr.md` durum satırı, `ROADMAP.md` "0.2.0" bölümü, `SECURITY.md` destek
tablosu (0.2.x), `docs/guides/installation.md` CDN örneği ve spec tipleri satırı, `faq.md`,
`introduction.md`.

### 2.5 Test altyapısı

- Headless koşucu her iki çalıştırmadan birinde "No summary found" veriyordu. Sebep: paket toplam
  ~122 s **sanal zaman** tüketiyor (ağır vendor modülleri, 50 ms beklemeler ileri sarılıyor) ve
  `--virtual-time-budget` 120 s idi; pivot/eklenti testleri eklenince sınır aşıldı. Varsayılan bütçe
  600 s yapıldı (asılı kalan sayfa yine hızlı çıkar: zamanlayıcı yoksa sanal zaman doğrudan bütçenin
  sonuna atlar).
- Teşhis için `?trace=1`: harness her testin süresini ekler, koşucu en çok zaman tüketen 12 testi
  yazar (`deno task test:browser "--url=/tests/?trace=1"`). Ölçüm: rapor testleri 59 s + 35 s
  (pdfmake/exceljs/ECharts yükleme), tablo filtre testi 9 s, portal 5,8 s.
- Özet bulunamadığında koşucu artık sayfanın sonunu da basar (asılı kalan test görünür).

## 3. Doğrulama (gerçek ölçümler, bu makine: Windows 11, Deno 2.9.10, Chrome headless)

| Kontrol                             | Sonuç                                                                                               |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| `deno task ci`                      | fmt, lint, check (194 dosya), **214 Deno testi geçti**, 60 yoksayıldı (tarayıcı), vendor doğrulandı |
| `deno task test:browser` (headless) | **271 geçti, 0 başarısız** – ardışık 3 koşu kararlı (6,2–7,6 s duvar saati)                         |
| Pencereli Chromium (`/tests/`)      | **271 geçti, 0 başarısız** (23,8 s)                                                                 |
| `deno task build`                   | ESM 23 dosya 385,4 KB (129,8 KB gzip); bundle 384,4 KB (120,8 KB gzip); 94 `.d.ts`; 3,0 s           |
| `deno task release:check`           | geçti (`codlook-chart@0.2.0`, spec tipleri dâhil)                                                       |
| `deno task pack`                    | `release/codlook-chart-0.2.0.tgz` 3897 KB                                                               |
| `deno task audit`                   | vendor sürümleri için bilinen zafiyet yok                                                           |

Test sayısı 0.1.0'a göre: Deno 206 → 214 (+pivot 4, +eklenti 2, +tipler 2), tarayıcı 261 → 271.

## 4. Kalanlar

- Git: bu turun tamamı çalışma ağacında, commit edilmedi; `v0.2.0` etiketi ve GitHub push
  kullanıcının onayıyla atılacak.
- İngilizce dokümantasyon portalı ve Linux headless görsel baseline'ı yol haritasında.
- `BaseSpec.datasource` tipi `Record<string, unknown> | string` olarak kalır (statik/özel kaynaklar
  da geçerli olduğu için `DataSourceSpec`'e daraltılmadı).

## 5. Ek – geliştirici deneyimi turu (26.12.2026)

Soru: "bir geliştirici için her şey rahatlıkla kullanılabilir mi?" Tespit edilen üç boşluk ve
pürüzler kapatıldı:

| Konu              | Değişiklik                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm iddiası       | README'lerdeki `npm install codlook-chart` satırı kaldırıldı; paket henüz yayınlanmadı (npm'de ad boş, 404). Depodan/sürüm arşivinden kurulum ve `dist/` kullanımı anlatılır. `CONTRIBUTING.md` sürüm adımlarına `repository`/`homepage`/`bugs` alanları eklendi.                                                                                                                                                    |
| Framework rehberi | `docs/guides/frameworks.md` (+ `.en.md`): React (`useEffect` + `handle.update`), Vue 3, Svelte 5, Angular, düz JS ve Web Component, Vite/bundler (`setVendorBase`), SSR (Next.js `ssr:false`, Nuxt `<ClientOnly>`, SvelteKit `onMount`), sık hatalar tablosu.                                                                                                                                                    |
| İngilizce portal  | 28 rehber sayfası `docs/guides/<id>.en.md` olarak çevrildi (4 000+ satır). Portal: sağ üstte TR/EN düğmesi, tercih `localStorage`'da, `?lang=en` ile paylaşılabilir; kenar çubuğu, kırıntı, sayfalayıcı, arama dizini, şema/vendor tabloları ve playground etiketleri dile göre; kök belgeler (changelog, yol haritası, katkı, mimari, sürüm notları) İngilizce sürümü olmadığı için uyarıyla Türkçe gösterilir. |
| Açılış sayfası    | `dist/integrity.json` bağlantısı `dist/` yoksa gizlenir (taze klonda 404 vermez).                                                                                                                                                                                                                                                                                                                                |

Testler: `tests/docs/content.test.js` her rehberin İngilizce kaynağının Türkçe ile aynı başlık ve
kod bloğu dizilimine sahip olduğunu, İngilizce H1'in Türkçe karakter içermediğini, JSON örneklerinin
ve `cc-schema`/`cc-include` bloklarının her iki dilde de geçerli olduğunu denetler; bağlantı testi
İngilizce kaynakları da tarar; `portal.browser.test.js` İngilizce modu (kabuk, kaynak, arama, geri
dönüş uyarısı, dil değiştirme) ve 28 İngilizce sayfanın hatasız çizimini doğrular.

Yolda bulunan hata: görsel regresyon testinin `report-basic` imzası rapor tarihini ("Rapor tarihi:
26.12.2026") içeriyordu; baseline 25.12'de kaydedildiği için test ertesi gün kırıldı. Spec'e sabit
`date` verildi, iki profilin baseline'ı yenilendi. Kod bloğu "Kopyala", canlı örnek "Sıfırla / JSON
kopyala / Playground'da aç" ve callout etiketleri de dile bağlandı.

Çeviri kuralları (katkı rehberinde de): İngilizce dosya Türkçe ile aynı yapıda kalır; kod
bloklarında anahtar, alan adı ve veri değerleri değişmez, yalnızca görünür etiketler (`title`,
`label`, `header`, `sectionTitle` …) çevrilir; canlı örnekler aynı Türkçe demo verisiyle çalışır.
Designer arayüzü Türkçe'dir; İngilizce rehber düğme adlarını parantez içinde Türkçe'siyle verir.
