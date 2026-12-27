# Changelog

Bu proje Semantic Versioning kullanır.

## [Unreleased]

### Added

- **Yapay zekâ ajanları için Agent Skill.** `skills/codlook-viz/`: SKILL.md (iş akışı, bileşen
  seçimi, spec temelleri, güvenlik kuralları), bileşen / veri kaynağı / rapor / ifade / framework
  referansları ve spec dosyalarını gerçek şemalarla doğrulayan `scripts/check-spec.js` (Deno,
  tarayıcısız; bileşen ağacını, dashboard widget'larını ve veri kaynaklarını gezer, bilinmeyen
  anahtarları uyarır). `skills/` fmt ve lint kapsamına alındı.
- **Çok dilli site ve bileşen arayüzü.** Site, ziyaretçinin tarayıcı dillerinden sunduğu ilkini açar
  (bugün Türkçe ve İngilizce; eşleşme yoksa İngilizce); gezinme çubuğundaki dil menüsü her dili
  kendi adıyla listeler, seçim hatırlanır, `?lang=` önceliklidir (`docs/assets/i18n.js`). Türkçe
  kaynak dildir; diğer diller `docs/i18n/<kod>.json` sözlükleriyle gelir, `deno task i18n` eksik ve
  kullanılmayan girdileri raporlar ve test olarak koşar. Kütüphane arayüz metinleri `render`
  seçeneği `locale` ile yerelin dil önekine göre seçilir (`src/core/i18n.js`, modül başına
  `messages.js`); `addLanguage("de", { datagrid: {…} })` ile uygulamadan yeni dil eklenir, eksik
  anahtarlar İngilizceye düşer. Varsayılan yerel `tr-TR` olarak kaldı. Playground ön ayarları, belge
  portalı ve örnek sayfalar aynı sözlükleri kullanır.
- **Örnek kartlarında kullanım sekmeleri.** Grafik galerisi ve DataGrid örneklerinde her kart,
  çizilen spec'ten üretilen JSON / HTML / React / Vue kodunu sekmelerle gösterir ve kopyalar
  (`examples/assets/snippets.js`). Seçilen sekme tüm kartlarda ortaktır ve hatırlanır.

### Fixed

- **Dashboard widget'larında grafikler kart yüksekliğini doldurmuyordu.** Bileşen doğrudan
  `.cv-widget-body` öğesine bağlandığı için gövdeyi esneten kurallar
  (`.cv-widget-body>.cv-component>…`) hiç eşleşmiyor, grafik tuvali 337 px'lik kartta 128 px'te
  kalıyor, tablolar kartın dışına taşıyordu. Seçiciler her iki yapıyı da kapsıyor; tarayıcı testi
  grafik tuvalinin ve tablo kaydırma alanının kartı doldurduğunu doğruluyor
  (`tests/dashboard/dashboard.browser.test.js`).
- **Tarayıcı test koşucusu ara sıra erken duruyordu.** Sanal zaman bütçesi 600 s iken görüntü ve
  barkod rasterleştirme testleri bütçeyi tüketebiliyordu; bütçe 1800 s oldu (boşta sanal zaman
  anında ilerlediği için duvar süresi değişmez).

- **Designer bant düzenleyici yakınlaştırmayı koruyor.** Her değişiklikte tuval yeniden kurulurken
  elle seçilen yakınlaştırma ve ızgara ayarı sıfırlanıyor, düzenleyici bir an varsayılan
  yakınlaştırmada çiziliyordu. Ayarlar artık taşınıyor ve ilk çizim gerçek genişlikle ölçülüyor; bu
  aynı zamanda sürükleme testlerindeki kararsızlığı giderdi.

- **Designer `handle.update()` sonrası boş kalıyordu.** Tema değişimi gibi güncellemelerde çekirdek
  veri yolu gövdeyi temizliyor, Designer kabuğunu yeniden kurmuyordu; Designer artık gelen satırları
  örnek veri olarak saklar ve kabuğunu korur.

### Changed

- **Yeni marka işareti.** V formlu, turkuaz vurgulu işaret: `mark.svg` (açık zemin, siyah),
  `mark-white.svg` (koyu zemin), `icon.svg` (koyu kare, favicon) ve `logo*.svg` yazı kilitleri.
  Gezinme çubuğu işareti temaya göre değiştirir; sosyal önizleme ve 512px ikon yeniden üretildi.
- **Nötr renk paleti ve Inter.** Yerleşik `dark` teması lacivert yerine nötr koyu griye (`#161616`
  zemin, `#1e1e1e` yüzey, `#2c2c2c` kenar, `#e8e8e8` metin) geçti; `light` temanın mürekkep/kenar
  renkleri de nötr tona çekildi. Her iki temanın yazı tipi yığını `Inter` ile başlar; belge portalı,
  örnekler ve ana sayfa Inter'i `vendor/inter` altından (OFL-1.1) yükler, kütüphane kendisi yazı
  tipi indirmez.
- **Belge portalı sadeleşti.** Canlı örnek çubuğu kısa düğmeler (Sıfırla · Kopyala · Playground) ve
  yalnızca hata durumunda görünen durum satırı kullanır; Barkod ve QR sayfasındaki örnekler canlı
  çizilir.
- **Tek site gezinme çubuğu.** Ana sayfa, belge portalı, örnekler, benchmark, test ve marka
  sayfaları aynı üst çubuğu kullanır (`docs/assets/nav.js` + `nav.css`): marka, sürüm rozeti, bölüm
  bağlantıları, sayfa başlığı, sayfaya özel denetimler için yuvalar ve tek bir tema anahtarı
  (`codlook-viz:theme`, portal ile paylaşılır). Sayfa başına yazılmış `<header>` stilleri
  kaldırıldı.

- **Proje adı LookChart → Codlook VIZ.** npm paketi `codlook-viz`, depo `github.com/codlook/viz`,
  canlı site `viz.codlook.com` (`CNAME`), dist yolları `dist/codlook-viz/…`, CSS/ID öneki `lc-` →
  `cv-`, CSS değişkenleri `--cv-*`, `data-cv-*` öznitelikleri, `CodlookVizError`, `CodlookVizSpec`.
  Yayınlanmış sürüm olmadığı için geçiş adımı yok.
- Marka: `docs/assets/brand/` altında sade ikon (C harfi ve yarım beyin, raporlama mavisi #1D4ED8),
  açık/koyu logo, sosyal önizleme ve 512 px PNG; favicon'lar ve portal/açılış sayfası markası.

### Added

- **Bantlı rapor düzeni** (`bands`): reportHeader / pageHeader / gruplar (iç içe, ara toplam, başlık
  yineleme, sayfa sonu, keepTogether) / detay / pageFooter / reportFooter; mm cinsinden mutlak
  konumlu öğeler (`label`, `field`, `line`, `box`, `image`, `component`), yürüyen toplamlar, `when`
  koşulu, zebra arka plan; ekranda gerçek sayfalar, PDF/HTML'de aynı konumlar, Excel/CSV'de tablo.
  Şablonlar: `bandedListReport`, `invoiceReport`.
- **Rapor parametreleri** (`parameters`): metin/sayı/tarih/boolean/seçim/çoklu seçim formu, zorunlu
  alan kapısı, `optionsFrom` (veri alanı ya da veri kaynağı), başlıkta özet, `autoApply`;
  `handle.setParams()` ve `params.*` ifade/veri kaynağı kapsamı; `report:params` olayı.
- **Alt rapor** (`subreport`): satır içi ya da URL'den rapor, `params` eşlemesi, satır devralma, üst
  raporun dışa aktarımına katılım.
- **Designer bant düzenleyici**: Bantlar düğmesi, mm cetvelli kâğıt, öğe sürükle/boyutlandır/
  ızgara, bant yüksekliği, grup ekleme, öğe paleti (etiket, alan, çizgi, kutu, resim, bileşen,
  barkod), kütüphaneden banda bırakma, klavye kısayolları, türe göre özellik paneli; "Bantlı liste"
  şablonu ve Barkod/QR palet girdisi.
- Dışa aktarma: Word (`docx`) ve görüntü (`png`) biçimleri
- `barcode` bileşeni: Code128/EAN/UPC/ITF/QR, rapor ve dashboard içinde; PDF/HTML/DOCX dışa
  aktarımda görüntü olarak
- Veri kaynakları: `file` (CSV/JSON/XLSX dosyası, `render(..., { files })`) ve `odata` (OData v4;
  sunucu tarafı filtre/sıralama/sayfalama).
- Dokümantasyon portalı İngilizce: 28 rehber sayfasının `*.en.md` çevirisi, sağ üstte TR/EN geçişi
  (tercih hatırlanır, `?lang=en` ile paylaşılabilir), arayüz metinleri ve arama dizini dile göre;
  İngilizce sürümü olmayan kök belgeler (changelog, yol haritası …) uyarıyla Türkçe gösterilir.
- `docs/guides/frameworks.md`: React, Vue 3, Svelte 5, Angular, Web Components, Vite/bundler ve SSR
  (Next.js, Nuxt, SvelteKit) entegrasyon rehberi.

### Fixed

- Görsel regresyon testi `report-basic` rapor tarihini sabitler (`date: "2026-01-15"`); varsayılan
  "bugün" DOM imzasını her gün değiştiriyor, testi ertesi gün kırıyordu. Baseline'lar yenilendi.
- Portal kod bloğu, canlı örnek ve not/uyarı (callout) etiketleri seçilen dile göre ("Copy",
  "Reset", "Open in playground", `> **Note:**`).

### Changed

- README'deki `npm install codlook-viz` satırı: paket henüz npm'de yayınlanmadı; depodan/sürüm
  arşivinden kurulum anlatılır. Açılış sayfası `dist/integrity.json` bağlantısını `dist/` yoksa
  gizler.

## [0.2.0] - 2026-12-25

### Added

- **Pivot tablo** (`type: "pivot"`): satır × sütun boyutları, çoklu ölçü, `dateUnit` ile tarih
  kovalama, satır toplamı sütunları ve genel toplam satırı, `maxColumns` sınırı; pivot öncesi
  `filters`/`computed`; DataGrid üzerinde çalıştığı için sanal kaydırma, sıralama, arama, CSV ve
  rapor dışa aktarımı hazır. Saf işlem `pivot(rows, spec)` core'dan dışa aktarılır. Designer
  paletinde "Pivot tablo", portal galerisinde örnek, DataGrid rehberinde bölüm.
- **Şemadan üretilen TypeScript spec tipleri**: `deno task build` artık `dist/types/specs.d.ts`
  üretir (`ChartSpec`, `TableSpec`, `PivotSpec`, …, `CodlookVizSpec` birleşimi, `RestDataSourceSpec`
  …) ve `index.d.ts`'ten dışa aktarır; derleme sırasında tsc ile örnek spec'lere karşı doğrulanır
  (`scripts/types-from-schema.js`).
- **Eklenti rehberi** (`docs/guides/plugins.md`): özel bileşen, veri kaynağı, ifade fonksiyonu,
  toplayıcı, tema ve geçiş kayıtları; `tests/core/plugins.test.js` rehberdeki örnekleri birebir
  çalıştırır.
- Kök açılış sayfası (`index.html`): canlı grafik, özellik ızgarası, ekran görüntüleri; GitHub Pages
  iş akışı (`pages.yml`), Dependabot (GitHub Actions), `CODE_OF_CONDUCT.md`, İngilizce `README.md`
  (Türkçe `README.tr.md`), `deno task shots` ekran görüntüsü betiği, `scripts/chromium.js` ortak
  headless yardımcıları, `tests/docs/links.test.js` bağlantı denetimi,
  `examples/assets/mock-banner.js` (statik barındırmada sahte API uyarısı),
  `deno task test:browser --visual-soft`.
- `format.notation: "compact"` (Intl compact: "2,5 Mn"); grafik değer ekseni etiketleri varsayılan
  olarak compact, `yAxis.format.notation: "standard"` ile tam biçim.

### Changed

- Grafik değer ekseni etiketleri varsayılan olarak compact biçimde (`format.notation: "compact"`);
  davranış değişikliği yalnızca eksen etiketlerindedir, tooltip ve etiketler aynı.

### Fixed

- Portaldaki Örnekler sayfasının 17 bağlantısı `docs/examples/…` yoluna gidiyordu (404); artık
  `../../examples/`.
- Dashboard örneğinde para birimi eksen etiketleri üst üste biniyordu (compact eksen biçimi).

## [0.1.0] - 2026-12-25

İlk yayın. Sürüm notları: [RELEASE-NOTES.md](RELEASE-NOTES.md). Aşağıdaki PHASE 1–12 girdileri bu
sürümü oluşturur.

### Added

- PHASE 12: Release – `deno task build` (`dist/codlook-viz/esm/` minified kod bölmeli ESM,
  `dist/codlook-viz/bundle/codlook-viz.min.js` tek dosya, `dist/vendor/` kopyası, `dist/types/`
  JSDoc'tan üretilen TypeScript bildirimleri (tsc, yalnızca derleme zamanı), `dist/integrity.json`
  SRI sha384 + boyutlar); `deno task test:browser` (headless Chromium koşucusu, kendi sunucusunu
  açar, görsel baseline kaydı `--record-visual`); `deno task release:check` (sürüm tutarlılığı,
  exports/files, CHANGELOG bölümü, TODO yok, dist bütünlüğü); `deno task pack` (npm tarball,
  `release/`); GitHub Actions `ci.yml` ve `release.yml` (etiketle yayın), issue/PR şablonları;
  `RELEASE-NOTES.md`; dist ve örnek sayfa tarayıcı testleri; görsel baseline'lar profil başına
  (pencereli / headless). `package.json`: sürüm 0.1.0, var olmayan `./export`/`./themes` girişleri
  kaldırıldı, `./designer` ve `types` eklendi; boş `src/export`, `src/themes`, `playground`,
  `docs/api`, `docs/examples` dizinleri silindi. `scripts/serve.js` `handler`/`serve()` dışa
  aktarır; sahte API `/api/flaky` sayacı `key` parametresiyle koşu başına tutulur.

### Changed

- PHASE 11: Veri hattı optimizasyonu (1M satır, aynı makine): compute 1557 → 662 ms, filter(ifade)
  345 → 152, search 836 → 626, sort(sayı) 2862 → 961, group 974 → 550, aggregate 276 → 62,
  runPipeline 3810 → 1982 ms ve 163 → 89 MB; Decimal aggregate 1925 → 1127, Decimal group 5618 →
  2780 ms. `handle.setFilters()` artık ağacı yeniden çizmez; bağlı bileşenler `filters` olayına
  kendileri tepki verir ve çağrı yeniden çekmeler bitince çözülür. `dashboard` artık
  `datasource/http.js`'e bağımlı değil (`clearCaches()`).

### Fixed

- PHASE 11 (yeni testlerin bulduğu hatalar): grafik tooltip'lerinde (pie/donut/funnel, waterfall,
  candlestick) veri adları HTML'e kaçışsız gömülüyordu (XSS); `sanitizeHtml` `data:image/svg+xml`
  URL'lerine izin veriyordu; tam sayı olmayan `version` sessizce kabul ediliyordu (şimdi
  `SCHEMA_INVALID`); çok derin parantez / çok uzun operatör zinciri `RangeError` veriyordu (şimdi
  sınırlı, `EXPRESSION_SYNTAX`); `aggregate` `as: "__proto__"` gibi adları kabul ediyordu (şimdi
  `UNSAFE_KEY`); GraphQL `mapping.items` belgelenenin aksine `data` köküne göre değil yük köküne
  göre çözülüyordu; sayfalanmış tablonun export'u yalnızca görünen sayfayı taşıyordu; adlandırılmış
  kaynağı paylaşan bileşenlerden biri yeniden çekerken/yok edilirken diğerleri `DATASOURCE_FAILED`
  alıyordu (iptal edilmiş önbellek girdisi devrediliyordu).

### Added

- PHASE 11: Testing & Optimization – Test paketi: güvenlik (`tests/security/`: 43 yüklük XSS korpusu
  canary ile sanitizer, text/html/stat/table/chart tooltip/report/dashboard üzerinden; ifade
  kaçışları; URL şemaları; prototip kirliliği; bozuk JSON), entegrasyon ve uçtan uca
  (`tests/integration/flows.browser.test.js`: REST → tablo → rapor → CSV/XLSX, GraphQL →
  grafik/stat/tablo tek istek, dashboard filtre → REST yeniden çekme, rapor + grafik + tablo →
  PDF/XLSX doğrulaması, designer → belge → rapor → PDF/XLSX/HTML), görsel regresyon
  (`tests/visual/`: grafik PNG 32×18 gri küçük resim toleranslı karşılaştırma, tablo/dashboard/rapor
  DOM yapı FNV-1a özeti; `?visual=record` ile baseline kaydı), mimari testi
  (`tests/core/architecture.test.js`: her motor yalnızca `core/` ve kendi klasörüne bağımlı,
  `src/index.js` motorları dinamik yükler, `eval`/`Function`/`innerHTML=` yok, her bileşenin
  şema+açıklaması var). Görevler: `deno task coverage`, `deno task audit` (OSV), `deno task size`
  gzip sütunu. Benchmark koşucusu `benchmarks/index.html` (tüm sayfalar, Markdown/JSON çıktı), saf
  veri hattı benchmark'ı `benchmarks/pipeline.html` (100k/1M), `reports/BENCHMARKS.md`. Çekirdek:
  `layeredScope` (katmanlı ifade kapsamı), `core/cache.js` (`registerCacheClearer`/`clearCaches`),
  `core/shared.js` (`startShared`/`joinShared`: sinyal başına ayrılan paylaşımlı istek),
  `RenderContext.settle()`.
- PHASE 10: Documentation – `docs/` geliştirici portalı: derlemesiz, Codlook VIZ'in kendi
  bileşenleriyle (`el`, `render`, `table`, `stat`, `row`, `html`, `designer`) inşa edilen statik
  site; DOM'suz Markdown ayrıştırıcı ve güvenli DOM üretimi (`innerHTML` yok), hash yönlendirme,
  breadcrumbs, scroll-spy TOC, Türkçe duyarlı arama (Ctrl+K), açık/koyu tema, duyarlı yerleşim, kod
  kopyalama; canlı JSON örnekleri (`json live`), JSON şemasından anlık API referansı (`cv-schema`),
  bileşen galerisi (`cv-components`), vendor tablosu, sürüm bilgisi; Playground (ön ayarlar, JSON ⇄
  Designer, paylaşım bağlantısı). 29 sayfa + Playground; Changelog/Roadmap/Katkı/Mimari kök
  dosyalardan yüklenir. İçerik testi her JSON örneğini gerçek şemalara karşı (bilinmeyen anahtarlar
  dâhil) doğrular. Kütüphane: `map` modülü DOM'suz ortamda yüklenebilir, kısayol `format` desteği;
  `chart` şemasına `opening`.
- PHASE 9: Designer – `designer` bileşeni: değişmez yol tabanlı belge modeli ve geri al/yinele
  (`src/designer/model.js`, `history.js`), JSON şemasından üretilen Türkçe özellik paneli (alan
  seçici, ifade, biçim, renk, liste editörleri, filtre ve sıralama oluşturucu, veri kaynağı seçici,
  tema editörü), bileşen kütüphanesi ve şablonlar (örnek veriden anlamlı başlangıç spec'leri),
  sürükle-bırak rapor tuvali (yapraklar gerçek `render()` ile, önbellekli) ve dashboard düzenleme
  modu entegrasyonu, Yapı ağacı, Veri paneli (JSON/CSV örnek veri, adlandırılmış kaynak
  ekleme/test), JSON editörü (doğrulamalı), önizleme, içe/dışa aktarma, localStorage taslak, klavye
  kısayolları. Çekirdek: `parseCsv` `core/data/csv.js`'e taşındı (REST adaptöründen yeniden dışa
  aktarılır).
- PHASE 8: DataSource & Dashboard – `rest` adaptörü (GET/POST/PUT/PATCH/DELETE, params, headers,
  `auth` sağlayıcıları (bearer/apiKey/basic/custom/fonksiyon/adlandırılmış; token asla spec'te
  değil), timeout, üstel geri çekilmeli retry + Retry-After, eş zamanlı istek tekilleştirme, TTL
  önbellek, page/offset/cursor sayfalama `client|all|server`, sunucu tarafı sort/search/filter
  parametreleri, `mapping` (items/total/cursor/hasMore/fields/transform, `[]` düzleştirme),
  JSON/text/CSV yanıt); `graphql` adaptörü (query/mutation, variables, operationName, `errors`
  işleme, `allowPartial`, Relay connection otomatik tanıma, imleç sayfalama); `websocket` adaptörü
  (append/replace/upsert, `send`, throttle, eventFilter, üstel yeniden bağlanma). Çekirdek:
  `ctx.resolveData(spec, signal, extra)` sorgu kapsamı, `ctx.subscribe()` (adaptör `subscribe` veya
  `refresh` yoklaması), `Component.refetch()/setData(rows, meta)/isServerSide()`, datasource'u
  `filters.` kullanan bileşenler filtre değişiminde yeniden çeker; DataGrid sunucu tarafı
  sayfalama/sıralama/arama/kolon filtresi (`pagination.mode: "server"`). `dashboard` bileşeni: CSS
  grid yerleşim (saf layout motoru: yerleştirme, çarpışma itme, yerçekimi, duyarlı ölçekleme),
  sürükle/boyutlandır düzenleme, statik bileşenler, sayfalar, şablonlar (`{{ tpl.* }}`), global
  filtre çubuğu (select/multiselect/text/number/date/daterange + ön ayarlar, chip'ler), bileşenlere
  enjekte edilen alan-duyarlı ifade filtreleri, çapraz filtreleme, periyodik yenileme, localStorage
  kaydet/yükle/sıfırla, JSON export, `exportModel()`. Geliştirme sunucusuna sahte
  REST/GraphQL/WebSocket API eklendi (`scripts/mock-api.js`).
- PHASE 7: Map Engine – `map` bileşeni: sağlayıcı bağımsız saf model + Leaflet adaptörü (karolar,
  canvas marker, özel ikon, kümeleme, ısı, daire, polyline/polygon, GeoJSON, choropleth, katman
  kontrolü, ölçek) ve ECharts geo adaptörü (karosuz choropleth/scatter/lines); 81 il Türkiye
  sınırları (`turkey-provinces`), Türkçe anahtar eşleme, quantize/quantile/linear renk skalaları,
  lejant, tam ekran, PNG/GeoJSON export, `exportModel()` ile rapora gömme, `clickFilter` ile konum
  filtreleme. Çekirdek: `filters.` kullanan spec'ler `setFilters` sonrası otomatik yeniden
  hesaplanır. Vendor: leaflet.heat kaldırıldı (kendi ısı katmanı), Türkiye GeoJSON eklendi, CARTO ön
  ayarları çıkarıldı (API anahtarı zorunlu oldu).
- PHASE 6: Report Engine – `report` bileşeni (başlık bandı, logo, şirket bloğu, tarih/dönem/para
  birimi/filtre özeti, header/footer `{{ page }}/{{ pages }}`, filigran, A4/A3/A5/Letter/Legal
  dikey/yatay, kenar boşlukları, sayfa kesme, kâğıt önizleme, araç çubuğu), bileşenlerin
  `exportModel()` sözleşmesi (tablo/grafik/stat/metin/html/konteyner), saf üreticiler ile PDF
  (pdfmake), Excel (ExcelJS; gruplar outline, alt/genel toplam `SUBTOTAL` formülü), bağımsız HTML,
  CSV, yazdırma (iframe); 10 hazır finansal rapor şablonu. Çekirdek: `Component.pipelineSpec()`,
  `validate` `undefined` anahtarları atlar, `stat` boş sınıf hatası, DataGrid `aggregate: false`.
- PHASE 5: Financial Engine – decimal.js klonu üzerinde tam para aritmetiği (`toDecimal`, 9
  yuvarlama modu, `configure`), kuruş kaybetmeyen `allocate`, KDV/ardışık
  iskonto/tevkifat/stopaj/fatura satırı ve belge toplamları, döviz dönüşümü ve kur farkı, yürüyen
  bakiye/devir/FIFO tahsilat eşleme/yaşlandırma, faiz/vade farkı/taksit planı, kâr-zarar; decimal
  `sum/avg/min/max/median` + `weightedAvg` + `balance` toplayıcıları ve 18 ifade fonksiyonu.
  Çekirdek: `isOpaqueValue` ile değer nesneleri kirlilik taramasından muaf, `INVALID_AMOUNT` hata
  kodu.
- PHASE 4: DataGrid – kendi sanal kaydırmalı `table` bileşeni: kolon çıkarımı ve finansal tipler,
  sıralama/filtre/arama/sayfalama (çekirdek hat üzerinden), gruplama + alt/genel toplam, dondurulmuş
  kolonlar, boyutlandırma, kolon menüsü, seçim, hücre düzenleme + doğrulama, kopyala/yapıştır,
  koşullu biçim, master-detail, CSV/TSV/JSON export. Çekirdekte `foldCase` ile 15x hızlı Türkçe
  arama.
- PHASE 3: Chart Engine – ECharts tembel yükleme, saf `buildOption` dönüştürücü, 17 grafik türü, 7
  finansal ön ayar, drill down, dataZoom, çoklu Y, threshold/reference/band, PNG/SVG/option export,
  büyük veri modu (lttb/large, otomatik value/time ekseni), grafik galerisi ve benchmark sayfası.
- PHASE 2: Core Engine – şema doğrulayıcı, güvenli erişim, ifade motoru, veri hattı
  (compute/filter/sort/group/aggregate/page), Intl formatlama, tema motoru, HTML temizleyici,
  bileşen/veri kaynağı kayıt defterleri, render yaşam döngüsü, `stat`/`text`/`html`/`row`/`column`
  bileşenleri, Deno + tarayıcı test altyapısı.
- PHASE 1: Teknoloji araştırması, lisans denetimi, mimari belge, yol haritası, proje iskeleti, Deno
  görevleri, vendor senkronizasyon betiği.
