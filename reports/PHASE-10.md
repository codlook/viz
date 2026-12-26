# PHASE 10 – Documentation

Tarih: 25.12.2026 · Durum: tamamlandı · Önceki faz: [PHASE-09.md](PHASE-09.md)

## 1. Yapılan işler

Statik, tarayıcıda çalışan bir **geliştirici portalı** (`docs/`): derleme adımı yok, sunucu tarafı
yok; `deno task serve` ile `http://localhost:4173/docs/` üzerinden açılır. Portalın kendisi
Codlook Chart'ın çekirdeğiyle (`el()`, `render()`, `applyTheme`, `sanitizeHtml`,
`table`/`stat`/`row`/`html` bileşenleri, `designer`) inşa edilmiştir; yani belgeler kütüphanenin
desteklemediği hiçbir özelliği gösteremez – bunu bir test de zorlar (aşağıda).

| Dosya                     | Görev                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/index.html`         | Kabuk; `createPortal()` çağrısı                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `docs/assets/markdown.js` | DOM'suz Markdown ayrıştırıcı → blok AST (`heading` benzersiz Türkçe slug'lı, `paragraph`, `code` dil+meta, iç içe `list` (sıralı/görev), `table` hizalı, `blockquote`, `hr`) ve satır içi (`code`, **kalın**, _eğik_, bağlantı, resim). Ham HTML metin olarak kalır.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `docs/assets/md-dom.js`   | AST → DOM (`innerHTML` yok); kod blokları dil etiketi, sözdizimi vurgusu (json/js/html/sh) ve **Kopyala** düğmesiyle; bağlantı ve resim URL'leri `isSafeUrl` denetiminden geçer; `> **Not/Uyarı/İpucu/Önemli**` çağrı kutuları                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `docs/assets/pages.js`    | 8 grup, 30 sayfa (29 istenen + Playground); Changelog/Roadmap/Katkı/Mimari sayfaları depodaki `.md` dosyalarından **doğrudan** yüklenir (tek kaynak)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `docs/assets/search.js`   | Türkçe duyarlı tokenizer (`İ/ı`, noktalı anahtarlar `page.size` → `page`, `size`, `page.size`), h1–h3 bölüm dizini, tam/önek eşleşme puanlama, başlık/bölüm ağırlıkları, snippet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `docs/assets/live.js`     | `LiveBlock`: JSON editörü (Tab → boşluk) + canlı çıktı; 300 ms debounce ile `render()`; JSON hatası durum satırında, son geçerli çizim ekranda kalır; Sıfırla / JSON kopyala / Playground'da aç                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `docs/assets/presets.js`  | Playground ön ayarları (bar, line, donut, table, kpis, report, dashboard, map)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `docs/assets/portal.js`   | `Portal`: hash router (`#/sayfa/başlık?sorgu`), kabuk (başlık çubuğu, sürüm rozeti, Ctrl+K arama, tema anahtarı), kenar çubuğu, breadcrumbs, makale, önceki/sonraki, scroll-spy TOC (`IntersectionObserver`), arama diyaloğu (`<dialog>`, klavye gezinmesi), tema kalıcılığı (`localStorage`); özel çitler: `json live [height=N] [stack]`, `cc-schema <tür>` (JSON şemasından **anlık** özellik tablosu, `table` bileşeniyle), `cc-include <yol>`, `cc-components` (kayıtlı tüm türler + mini canlı örnek), `cc-vendors` (`vendor/manifest.json`), `cc-gallery`, `cc-version`; **Playground**: ön ayar seçimi, JSON ⇄ Designer modu (gidiş-dönüş `getDocument()` ile), paylaşım bağlantısı (`#/playground?spec=<base64url>`), sayfalardan "Playground'da aç" aktarımı (`sessionStorage`) |
| `docs/assets/portal.css`  | `--cc-*` değişkenleriyle duyarlı yerleşim (1180/900/600 px kırılımları), açık/koyu, yazdırma                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `docs/guides/*.md` (26)   | Giriş, Kurulum, Hızlı Başlangıç, Playground, Core Engine, JSON Yapılandırması, Chart Engine, DataGrid, Map Engine, Financial Engine, Report Engine, Dashboard, REST API, GraphQL, Veri Kaynakları, Export Engine, Tema Motoru, Designer, Güvenlik, Performans, Test, API Referansı, Örnekler, Geçiş Rehberi, SSS, Sorun Giderme                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

İstenen 29 sayfanın tamamı mevcut (Mimari, Changelog, Yol Haritası ve Katkı kök dizindeki
dosyalardan gelir); ek olarak Playground sayfası vardır. Sayfalarda 40'tan fazla **canlı** örnek
bulunur: JSON düzenlenince bileşen anında yeniden çizilir. API referansı elle yazılmış tablolardan
değil, çalışan kütüphanenin `schema` nesnelerinden üretilir; bileşen galerisi `listComponents()`
çıktısından gelir; vendor tablosu manifestten okunur; sürüm bilgisi `VERSION`/`CURRENT_SPEC_VERSION`
sabitlerinden gelir.

### Dokümantasyon yazarken bulunan ve düzeltilen kütüphane sorunları

- `src/maps/index.js`: Leaflet içe aktarma anında `window` kullanır; harita modülü artık DOM yokken
  (Deno, şema incelemesi) yalnızca şemasını dışa aktarır, çizim `COMPONENT_FAILED` verir. Böylece
  içerik testi tüm bileşen şemalarını Deno'da yükleyebilir.
- `map` kısayolu (`latField/lngField`) üst düzey `format` anahtarını sessizce yok sayıyordu → şemaya
  eklendi ve örtük katmana aktarılıyor.
- `chart` şemasında `opening` (nakit akışı / borç-alacak ön ayarlarının okuduğu anahtar) eksikti →
  eklendi.
- `tests/dashboard/dashboard.browser.test.js`: sabit 80 ms beklemeler, daha ağır test sayfasında
  yarış üretiyordu → sınırlı yoklama (`until`).

### İçerik doğrulaması (`tests/docs/content.test.js`)

Portalın "kendi kütüphanemizi kullanıyor" iddiası testle güvence altındadır: her sayfadaki **her**
`` ```json `` bloğu (`fragment` işaretli parçalar hariç) `prepareSpecSync` + gerçek bileşen
şemasıyla, iç içe `components`/`widgets`/`pages`/designer `document`/`datasources` dâhil doğrulanır;
ayrıca şemanın tanımadığı anahtarlar (yazım hataları, var olmayan özellikler) hata sayılır. Bu
denetim yazım aşamasında `taxNo`→`taxId`, dashboard şablon biçimi, mock API alan adları gibi 10'dan
fazla hatayı yakaladı. Her `#/sayfa/başlık` bağlantısının gerçek bir başlığa gittiği, her
`cc-schema` adının kayıtlı bir türe karşılık geldiği de denetlenir.

## 2. Değişen / eklenen dosyalar

| Dosya                                                                                                                                 | Değişiklik                                    |
| ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `docs/index.html`, `docs/assets/{markdown,md-dom,pages,search,live,presets,portal}.js`, `docs/assets/portal.css`                      | **yeni**                                      |
| `docs/guides/*.md` (26 sayfa)                                                                                                         | **yeni**                                      |
| `tests/docs/{markdown,search,content}.test.js` (12 test), `tests/docs/portal.browser.test.js` (4 tarayıcı testi), `tests/manifest.js` | **yeni**                                      |
| `benchmarks/docs.html`                                                                                                                | **yeni**                                      |
| `src/maps/index.js`, `src/maps/schema.js`, `src/maps/model.js`                                                                        | DOM'suz yükleme; kısayol `format`             |
| `src/charts/schema.js`                                                                                                                | `opening` anahtarı                            |
| `tests/dashboard/dashboard.browser.test.js`                                                                                           | yarışsız bekleme                              |
| `deno.json`                                                                                                                           | `check`/`lint`/`fmt` kapsamına `docs/assets/` |
| `ROADMAP.md`, `CHANGELOG.md`, `README.md`, `ARCHITECTURE.md`                                                                          | Faz 10                                        |

## 3. Test sonuçları

| Ortam    | Komut                                                              | Sonuç                                                                    |
| -------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Deno     | `deno task ci` (fmt:check, lint, check, test, vendor:verify, size) | **176 passed, 0 failed, 43 ignored** (tarayıcı testleri Deno'da atlanır) |
| Chromium | `http://localhost:4173/tests/`                                     | **219 passed, 0 failed**                                                 |

Docs testleri: markdown (6), search (2), içerik doğrulama (4; 30 sayfa, 40+ spec, 30+ iç bağlantı),
portal tarayıcı (4: kabuk/yönlendirme/TOC/canlı blok/kopyala; şema tabloları/galeri/vendor/include;
arama/tema/playground/designer gidiş-dönüş/paylaşım bağlantısı; 30 sayfanın tamamının hatasız
çizimi).

Görsel doğrulama: açık/koyu tema, 375 px mobil görünüm (menü düğmesi, kenar çubuğu gizli, sürüm
rozeti gizli), api-reference/examples/designer/data-sources/graphql/financial-engine sayfalarında
konsol hatası yok.

## 4. Eksik / ertelenen özellikler

- Çevrimdışı önceden derlenmiş arama dizini yok; dizin ilk aramada istemcide oluşturulur (42 ms,
  aşağıda).
- Sürümlü belge (v0.1/v1.0 seçici) ve İngilizce çeviri yok.
- Kod blokları için tam bir sözdizimi vurgulayıcı yerine hafif bir tokenizer kullanılır
  (json/js/html/sh).
- Playground'da paylaşılan tanım URL'de taşınır; çok büyük tanımlar için kısaltma servisi yoktur
  (bilinçli: sunucu yok).

## 5. Performans (gerçek ölçüm)

`benchmarks/docs.html`, Chromium, görünür sekme, 3 tekrarın medyanı:

| Senaryo                                                   | Boyut                | Süre                   |
| --------------------------------------------------------- | -------------------- | ---------------------- |
| Markdown ayrıştırma (tüm sayfalar)                        | 30 sayfa, 190 KB     | 18,4 ms                |
| Markdown → DOM (canlı bloklar hariç)                      | 30 sayfa             | 19,2 ms                |
| Arama dizini oluşturma                                    | 30 sayfa             | 42,3 ms                |
| Arama sorgusu                                             | 267 bölüm × 50 sorgu | 43,1 ms (0,9 ms/sorgu) |
| Sayfa geçişi → içerik hazır (yalnızca metin)              | json-configuration   | 73,7 ms                |
| Sayfa geçişi → içerik hazır (10 canlı grafik)             | chart-engine         | 189,4 ms               |
| Sayfa geçişi → içerik hazır (15 şema tablosu, 100+ satır) | api-reference        | 105,2 ms               |

Portal varlıkları: `docs/assets` 116 KB (sıkıştırmasız), kütüphane dışında bağımlılık yok. Vendor
kütüphaneleri sayfaya göre tembel yüklenir (grafik içermeyen sayfa ECharts'ı indirmez).

## 6. Sonraki faz: PHASE 11 – Testing & Optimization

- Entegrasyon testleri: REST → tablo → rapor → PDF gibi uçtan uca senaryolar; güvenlik testleri
  (sanitize/URL/ifade sandbox'ı için kötü girdi takımı); görsel regresyon (canvas/SVG çıktılarının
  piksel karşılaştırması).
- Benchmark raporu: tüm `benchmarks/*.html` sayfalarını tek komutla koşturan ve
  `reports/BENCHMARKS.md` üreten koşucu.
- Ölçüme dayalı optimizasyon: 100k+ satırda veri hattı (gruplama/toplama) profili; gerekirse Web
  Worker.
- Kapsam ölçümü (`deno test --coverage`) ve eksik dalların kapatılması.
