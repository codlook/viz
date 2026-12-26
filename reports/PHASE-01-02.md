# Faz Raporu: PHASE 1 (Research & Architecture) ve PHASE 2 (Core Engine)

Tarih: 2026-12-24

## 1. Yapılan İşler

### PHASE 1

- Kullanıcı tercihiyle **Node.js'siz, tarayıcı-native ESM** mimarisi benimsendi; geliştirme aracı
  olarak yalnızca tek binary Deno (2.9.10, winget ile kuruldu) kullanılıyor.
- 29 aday kütüphanenin sürüm ve lisansı jsDelivr npm aynasından `package.json` okunarak doğrulandı
  (TECHNOLOGY-RESEARCH.md).
- Lisans denetimi yapıldı; AG Grid Community'nin ücretli Enterprise sınırı ve SheetJS CE'nin
  güncellik sorunu nedeniyle reddedildi (LICENSE-AUDIT.md).
- Seçimler: ECharts 6.1.0, kendi DataGrid, Leaflet 1.9.4 (+markercluster, heat), decimal.js 10.6.0,
  pdfmake 0.3.16 + native print, ExcelJS 4.4.0.
- 7 paket, 24 dosya, 4.25 MB vendor build indirildi; SHA-256 özetleri `vendor/MANIFEST.lock.json`
  dosyasında.
- ARCHITECTURE.md (12 ADR), ROADMAP.md, SECURITY.md, CONTRIBUTING.md, README.md, LICENSE (MIT),
  deno.json görevleri, `scripts/vendor-sync.js`, `scripts/serve.js`, `scripts/size.js`.

### PHASE 2

`src/core/` altında (yaklaşık 134 KB yorumlu kaynak):

| Modül          | İçerik                                                                                                                                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `errors.js`    | `CodlookChartError` (code, path, details), 14 hata kodu                                                                                                                                                                                            |
| `safe.js`      | `__proto__`/`constructor`/`prototype` reddi, `safeGet`, `getPath`, `cloneJson`                                                                                                                                                                  |
| `schema.js`    | JSON Schema alt kümesi doğrulayıcı (`new Function` yok, CSP uyumlu), `applyDefaults`                                                                                                                                                            |
| `expression/`  | Tokenizer + Pratt parser + evaluator; `eval` yok; 60 beyaz listeli fonksiyon; `{{ }}` interpolasyon; AST önbelleği                                                                                                                              |
| `data/`        | `compute`, `filter` (18 operatör + and/or/not/expr), `search`, `sort` (kararlı, çok kolonlu, tr-TR collator, null kuralı), `group` (çok seviyeli, tarih kovalama), `aggregate` (10 toplayıcı, takılabilir kayıt defteri), `page`, `runPipeline` |
| `format.js`    | Intl tabanlı number/currency/percent/date/datetime/time/boolean/bytes; parantezli negatif; decimal string hassasiyeti korunur                                                                                                                   |
| `theme.js`     | Tema JSON → `--cc-*` CSS değişkenleri; light/dark; `extends` ile kalıtım                                                                                                                                                                        |
| `sanitize.js`  | DOMParser tabanlı beyaz liste HTML temizleyici; `isSafeUrl`, `assertRequestUrl`                                                                                                                                                                 |
| `registry.js`  | Bileşen ve veri kaynağı kayıt defterleri; tembel yükleyiciler; `static` kaynak                                                                                                                                                                  |
| `context.js`   | Render bağlamı: olaylar, filtre durumu, adlandırılmış paylaşılan veri kaynakları, auth sağlayıcı                                                                                                                                                |
| `component.js` | Yaşam döngüsü (mount/update/setData/resize/destroy), hata kutusu, parent scope kalıtımı                                                                                                                                                         |
| `render.js`    | `render()`, `Handle` (update/setData/setFilters/export/destroy), `mountChild`, `visible` koşulu                                                                                                                                                 |
| `components/`  | `stat` (KPI, karşılaştırma, trend), `text`, `html`, `row`, `column`                                                                                                                                                                             |

## 2. Değişen Dosyalar

Yeni: `ARCHITECTURE.md`, `TECHNOLOGY-RESEARCH.md`, `LICENSE-AUDIT.md`, `ROADMAP.md`, `SECURITY.md`,
`CONTRIBUTING.md`, `CHANGELOG.md`, `README.md`, `LICENSE`, `deno.json`, `package.json`,
`.gitignore`, `.editorconfig`, `.claude/launch.json`, `vendor/manifest.json`,
`vendor/MANIFEST.lock.json`, `vendor/**` (24 dosya), `scripts/*.js` (3), `src/index.js`,
`src/core/**` (23 dosya), diğer motorlar için yer tutucular
(`src/{charts,datagrid,maps,reports,dashboard}/index.js`,
`src/datasource/{rest,graphql,websocket}.js`), `tests/harness.js`, `tests/index.html`,
`tests/manifest.js`, `tests/core/*.test.js` (11), `examples/index.html`.

## 3. Test Sonuçları

| Ortam                                          | Sonuç                                             |
| ---------------------------------------------- | ------------------------------------------------- |
| `deno task test`                               | 44 geçti, 0 başarısız, 8 atlandı (DOM gerektiren) |
| `tests/index.html` (Chromium, tarayıcı)        | 52 geçti, 0 başarısız                             |
| `deno task check` (JSDoc tip denetimi, strict) | 55 dosya, hata yok                                |
| `deno lint`                                    | 55 dosya, hata yok                                |
| `deno task vendor:verify`                      | 24 dosya doğrulandı                               |

Güvenlik testleri geçen senaryolar: prototype pollution (JSON anahtarı), `this`/`new`/atama
ifadeleri, `__proto__`/`constructor` erişimi,
`<script>`/`onerror`/`javascript:`/`<iframe>`/`<svg onload>` temizliği, `file:`/`ftp:` URL reddi.

## 4. Performans (gerçek ölçüm)

- Veri hattı, 100.000 satır: filtre + 2 kolon sıralama + 2 seviye gruplama + 2 toplayıcı → **200
  ms** (Deno, V8, bu makine). Tarayıcıda aynı test 652 ms toplam süit içinde koştu.
- `src/core` 134 KB sıkıştırılmamış/yorumlu kaynak. Minify ölçümü Faz 11'de yapılacak.

## 5. Eksikler ve Notlar

- Web Worker ile veri işleme henüz yok; 1 milyon satır senaryosu Faz 11'de ölçülecek.
- Decimal toplayıcılar (para için) Faz 5'te finans modülüyle gelecek; şu an `sum`/`avg` Number
  kullanır.
- `handle.export()` yalnızca export destekleyen bileşenlerde çalışır (grafik/tablo/rapor
  fazlarında).
- Yapısal filtre değerleri (`{ field, op, value }`) `{{ }}` ile interpolasyon almaz; dinamik
  filtreler için `{ expr: "..." }` kullanılır. Bu bilinçli bir karar: filtre değerleri son kullanıcı
  girdisi olabilir ve ifade motoruna girmemelidir.
- Hiçbir commit yapılmadı; depo çalışma ağacında durmaktadır.

## 6. Sonraki Faz

PHASE 3 – Chart Engine: ECharts tembel yükleme, JSON → option dönüştürücü (Deno'da test edilebilir
saf fonksiyon), 17 grafik türü, finansal ön ayarlar, etkileşimler, export, büyük veri modu ölçümü.
