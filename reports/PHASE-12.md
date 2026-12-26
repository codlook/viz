# PHASE 12 – Release (0.1.0)

Tarih: 25.12.2026 · Durum: tamamlandı · Önceki faz: [PHASE-11.md](PHASE-11.md) · Sürüm notları:
[RELEASE-NOTES.md](../RELEASE-NOTES.md)

## 1. Yapılan işler

Spesifikasyonun PHASE 12 başlıkları (final audit, documentation review, package build, versioning,
release preparation) ve §20 "Sürümleme ve Yayınlama" maddeleri tek tek ele alındı. İlke: yayın
adımları da kodla doğrulanır; "paket oluşturulabiliyor" iddiası bir betik ve bir tarayıcı testiyle
kanıtlanır.

### 1.1 Paket derlemesi – `deno task build` (`scripts/build.js`)

| Çıktı                                    | İçerik                                                                                                                             | Ölçüm                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `dist/codlook-chart/esm/`                    | `deno bundle --code-splitting --minify`: giriş `index.js` + motor başına parça (charts, datagrid, maps, …); tembel yükleme korunur | 22 dosya, 378 KB ham / 127 KB gzip        |
| `dist/codlook-chart/bundle/codlook-chart.min.js` | Tek dosya ESM (vendor yine tembel)                                                                                                 | 377 KB / 118 KB gzip                      |
| `dist/vendor/`                           | `vendor/` kopyası (lisanslar dâhil)                                                                                                | manifest ile aynı                         |
| `dist/types/`                            | JSDoc'tan `tsc --emitDeclarationOnly` ile üretilen bildirimler (`npm:typescript` yalnızca derleme zamanında çalışır, dağıtılmaz)   | 91 `.d.ts`                                |
| `dist/integrity.json`                    | Her dosya için SRI `sha384-…`, ham ve gzip boyut, sürüm                                                                            | dist (vendor hariç) 1111 KB / 332 KB gzip |

Bundle'ların dizin derinliği bilinçli olarak `src/<motor>/` ile aynı tutuldu: `core/vendor.js`
içindeki `new URL("../../vendor/", import.meta.url)` dist içinde `dist/vendor/`'a çözülür; kullanıcı
`setVendorBase()` çağırmak zorunda kalmaz. `tests/dist/dist.browser.test.js` bunu doğrular: dist
girişinden `chart` + `table` + `stat` çizilir, ECharts'ın `dist/vendor/` altından geldiği ve
`VERSION`'ın `integrity.json` ile eşleştiği denetlenir; tek dosya bundle'ın dışa aktarım listesi kod
bölmeli bundle ile karşılaştırılır. Test, `dist/` yoksa kendini atlar.

### 1.2 Sürümleme ve paket meta verisi

- `package.json`, `deno.json` ve `src/core/index.js` `VERSION` → **0.1.0**; `release:check` üçünün
  eşitliğini zorlar.
- `package.json` `exports`: var olmayan `./export` ve `./themes` girişleri kaldırıldı (boş
  dizinlerle birlikte); `./designer`, `./datasource/graphql`, `./datasource/websocket`, `./dist/*`,
  `./vendor/*` eklendi; her giriş `types` (dist) + `default` (src) verir. `files`: `src`, `vendor`,
  `dist`, lisans ve belge dosyaları. `prepack` build + release:check çalıştırır.
- `CHANGELOG.md`: `[0.1.0] - 2026-12-25` bölümü (PHASE 1–12 girdileri), `[Unreleased]` boş.
- `RELEASE-NOTES.md`: öne çıkanlar, kurulum, doğrulama, bilinen sınırlar, yükseltme.
- CommonJS derlemesi **yok**: kütüphane DOM gerektirir. Gerekçe ARCHITECTURE §13 ve Kurulum
  sayfasında yazılıdır.

### 1.3 Yayın hazırlığı

- `scripts/release-check.js` (`deno task release:check`): semver, üç sürüm alanı, CHANGELOG bölümü,
  RELEASE-NOTES/LICENSE varlığı, her `exports`/`files` hedefinin varlığı, her `src/<motor>/`'ın dışa
  aktarılması, `src` içinde TODO/FIXME olmaması, dist varsa `integrity.json` ile byte düzeyinde
  eşleşme ve `.d.ts` hedefleri.
- `scripts/pack.js` (`deno task pack`): npm olmadan npm tarball'ı (`package/` ön eki, `files`
  listesi) – `release/codlook-chart-0.1.0.tgz`: 3.874 KB, 316 giriş. Arşiv hazırlama dizininde göreli
  yollarla üretilir; GNU tar için `--force-local` geri dönüşü vardır.
- `scripts/browser-test.js` (`deno task test:browser`): kendi statik sunucusunu boş bir portta açar,
  Chromium/Edge'i bulur (`CODLOOK_CHART_BROWSER` ile seçilebilir),
  `--headless=new
  --virtual-time-budget --dump-dom` ile test sayfasını çalıştırır, özet ve `✗`
  satırlarını ayrıştırır, başarısızlıkta 1 döner. `--record-visual` görsel baseline'ları
  `tests/visual/baselines.headless.js` dosyasına yazar.
- Görsel regresyon profilleri: pencereli tarayıcı ile headless Chromium farklı piksel üretir
  (chart-bar ortalama fark 10.4, eşik 6). Eşik gevşetilmedi (ölçüm: aynı biçimde iki farklı grafik
  arasındaki fark 8.9, bir serinin yarısının düşmesi 25.8); bunun yerine baseline'lar profil başına
  tutulur: `baselines.js` (pencereli) ve `baselines.headless.js`; koşucu `?visual-profile=headless`
  geçirir.
- `tests/examples/examples.browser.test.js`: 8 örnek sayfa iframe'de yüklenir; en az bir bileşen
  çizilmeli, hiçbir `.cc-error` olmamalı.
- GitHub Actions: `ci.yml` (push/PR: `deno task ci`, `test:browser`, `audit`, `build`,
  `release:check`, `pack`, artefakt yükleme) ve `release.yml` (`v*` etiketi: etiketin `package.json`
  sürümüyle eşleştiğini doğrular, aynı denetimleri koşar, tarball + dist zip + `integrity.json` ile
  GitHub Release oluşturur, notlar `RELEASE-NOTES.md`'den). Hata/özellik issue şablonları ve PR
  kontrol listesi.
- `scripts/serve.js`: `handler` ve `serve(port)` dışa aktarılır; `import.meta.main` ile CLI
  davranışı korunur. Sahte API `/api/flaky` sayacı `key` parametresiyle koşu başına tutulur (aynı
  sunucuda ardışık koşular birbirini etkilemez – pencereli ikinci koşuda ortaya çıkan test
  kırılganlığı böyle giderildi).

### 1.4 Dokümantasyon gözden geçirmesi

- "alpha" ifadeleri kaldırıldı (SSS, Geçiş Rehberi); Kurulum sayfasına **Dağıtım biçimleri** tablosu
  (kaynak / kod bölmeli / tek dosya / tipler / bütünlük), npm ve CDN kullanımı, CommonJS gerekçesi,
  gzip'li boyut tablosu eklendi.
- Portal'a **Sürüm Notları** sayfası (`RELEASE-NOTES.md` kökten yüklenir); içerik testi 31 sayfa.
- `SECURITY.md` desteklenen sürüm tablosu; `LICENSE-AUDIT.md` tarih ve derleme zamanı araçları
  (TypeScript Apache-2.0, GitHub Actions eylemleri MIT); `CONTRIBUTING.md` yeni görevler ve "Sürüm
  çıkarma" adımları; `README.md` kurulum tablosu ve 0.1.0 durumu; ARCHITECTURE §13 Dağıtım yeniden
  yazıldı; ROADMAP PHASE 12 `[x]`.

## 2. Değişen dosyalar

**Yeni:** `scripts/build.js`, `scripts/browser-test.js`, `scripts/release-check.js`,
`scripts/pack.js`, `scripts/tsconfig.types.json`, `tests/dist/dist.browser.test.js`,
`tests/examples/examples.browser.test.js`, `tests/visual/baselines.headless.js`,
`.github/workflows/ci.yml`, `.github/workflows/release.yml`, `.github/ISSUE_TEMPLATE/bug_report.md`,
`.github/ISSUE_TEMPLATE/feature_request.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `RELEASE-NOTES.md`,
`reports/PHASE-12.md`.

**Değişen:** `package.json`, `deno.json`, `src/core/index.js` (`VERSION`), `scripts/serve.js`,
`scripts/mock-api.js`, `tests/visual/visual.browser.test.js`,
`tests/datasource/live.browser.test.js`, `tests/manifest.js`, `tests/docs/content.test.js`,
`.gitignore` (`dist/`, `release/`), `CHANGELOG.md`, `README.md`, `ROADMAP.md`, `ARCHITECTURE.md`
(§13), `SECURITY.md`, `LICENSE-AUDIT.md`, `CONTRIBUTING.md`, `docs/assets/pages.js`,
`docs/guides/{installation,faq,migration-guide,testing}.md`.

**Silinen:** boş `src/export/`, `src/themes/`, `playground/`, `docs/api/`, `docs/examples/`.

## 3. Test sonuçları

| Denetim                                        | Sonuç                                                                                                      |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `deno task ci`                                 | fmt:check (182 dosya) ✓ · lint (158) ✓ · check ✓ · test **203 geçti / 0 düştü** · vendor:verify ✓ · size ✓ |
| `deno task test:browser` (headless Chromium)   | **259 geçti / 0 düştü** (duvar saati 17 s, sanal zaman bütçesi 120 s)                                      |
| Tarayıcı paketi, pencereli Chromium (`tests/`) | **259 geçti / 0 düştü** (28 s; görsel baseline'lar `desktop` profili)                                      |
| `deno task audit`                              | 7 paket, OSV'de bilinen açık yok                                                                           |
| `deno task build` + `release:check`            | ✓ – 22 esm parçası, tek dosya, 91 `.d.ts`, integrity eşleşiyor                                             |
| `deno task pack`                               | `release/codlook-chart-0.1.0.tgz` 3.874 KB, 316 giriş                                                          |

## 4. Kabul kriterleri (promt.md §23) – hangi testle kanıtlandığı

| Kriter                                       | Kanıt                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Core Engine çalışıyor                        | `tests/core/*` (61 Deno testi), `tests/core/render.browser.test.js`                                          |
| JSON konfigürasyonu doğrulanıyor             | `tests/core/schema.test.js`, `tests/security/malformed.test.js`, docs içerik testi (her örnek şemaya karşı)  |
| Grafikler çalışıyor                          | `tests/charts/*`, `tests/visual/*`, benchmark 100k nokta                                                     |
| DataGrid çalışıyor                           | `tests/datagrid/*`, benchmark 100k satır                                                                     |
| Finansal hesaplamalar doğrulanıyor           | `tests/finance/*` (gerçek fatura senaryoları, Decimal)                                                       |
| Harita sistemi çalışıyor                     | `tests/maps/*`, benchmark 10k marker                                                                         |
| REST / GraphQL bağlantısı çalışıyor          | `tests/datasource/*`, `tests/integration/flows.browser.test.js` (sahte API ile gerçek `fetch`)               |
| Dashboard oluşturulabiliyor                  | `tests/dashboard/*`, entegrasyon testi (filtre → REST)                                                       |
| PDF / Excel / HTML export                    | `tests/reports/*`, entegrasyon (PDF başlığı, ExcelJS ile geri okuma, HTML DOM)                               |
| Responsive tasarım                           | `dashboard responsive columns` testi (`tests/dashboard/dashboard.browser.test.js`), portal yerleşim testleri |
| Güvenlik testleri geçiyor                    | `tests/security/*` (43 XSS yükü, canary 0)                                                                   |
| Unit / Integration / E2E testler geçiyor     | 203 Deno + 259 tarayıcı testi (headless ve pencereli) yeşil                                                  |
| Benchmark sonuçları raporlanmış              | `reports/BENCHMARKS.md`, `benchmarks/results/2026-12-25.json`                                                |
| Bağımlılık lisansları doğrulanmış            | `LICENSE-AUDIT.md`, `deno task vendor:verify`, `deno task audit`                                             |
| Dokümantasyon sitesi çalışıyor               | `tests/docs/*` (31 sayfa, her sayfa hatasız render)                                                          |
| Dokümantasyon kendi kütüphanemizi kullanıyor | portal `render()`/`table`/`stat`/`designer` ile inşa edilir (`docs/assets/portal.js`)                        |
| Örnek projeler çalışıyor                     | `tests/examples/examples.browser.test.js` (8 sayfa)                                                          |
| npm paketi oluşturulabiliyor                 | `deno task pack` → tarball; `deno task release:check`; `tests/dist/*` dist'i tarayıcıda çalıştırır           |

## 5. Eksikler ve bilinçli kararlar

- **Git etiketi ve npm yayını** depo sahibinin adımıdır: depo henüz commit içermiyor. Önerilen sıra:
  ilk commit → `git tag v0.1.0` → push; `release.yml` yayını oluşturur. `npm publish` için npm
  hesabı gerekir (kütüphane npm'siz derlenir; yalnızca yayın komutu npm ister).
- **CommonJS yok** (gerekçeli, §1.2). `src/` okunabilir kalır; minified kod yalnızca `dist/`'tedir.
- **Headless koşucu** Chromium tabanlı tarayıcı ister; Firefox/WebKit koşucusu yok. GitHub'ın ubuntu
  runner'ında Chrome hazır gelir.
- **Görsel baseline'lar** iki profil için kayıtlıdır (Windows pencereli, Windows headless). Linux
  CI'da ilk koşuda `--record-visual` ile Linux headless baseline'ının kaydedilmesi gerekebilir; DOM
  özetleri ortamdan bağımsızdır.
- **Tip bildirimleri** JSDoc'tan türetilir; spec parametreleri `Record<string, unknown>` olarak
  kalır, bileşen bazında daraltılmış tipler (JSON şema → TS) gelecek iştir.
- Bu fazda **kütüphane davranışı değişmedi**; yalnızca `VERSION`, paketleme ve test altyapısı.

## 6. Performans

Bu fazda ölçüm değişikliği yok; dağıtım boyutları (`deno task build` çıktısı): kod bölmeli ESM 378
KB ham / 127 KB gzip (ilk sayfa yalnızca `index.js` + core parçalarını alır), tek dosya 377 KB / 118
KB gzip, 91 `.d.ts`. Tam benchmark tablosu `reports/BENCHMARKS.md`.

## 7. Sonraki adımlar (0.1.x / 0.2.0)

1. İlk commit, `v0.1.0` etiketi, GitHub Release ve npm yayını (depo sahibi).
2. Linux headless görsel baseline'ı; CI'da görsel testlerin zorunlu kalması.
3. JSON şemasından bileşen başına TS tipleri (`ChartSpec`, `TableSpec`, …).
4. Web Worker veri hattı (1M satır etkileşimli senaryo için, ölçümle).
5. PDF üretiminin worker'a taşınması (10k satır 4.6 s).

## 8. Ek – açık kaynak hazırlık turu (25.12.2026, etiket sonrası)

Kullanıcı geri bildirimi: portaldaki Örnekler sayfası `docs/examples/finance.html` gibi var olmayan
yollara gidiyordu; proje "gerçek bir açık kaynak rakip" gibi görünmüyordu. Yapılanlar:

| Konu               | Değişiklik                                                                                                                                 | Doğrulama                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Kırık bağlantılar  | `docs/guides/examples.md` içindeki 17 bağlantı `../../examples/`, `../../benchmarks/` oldu (portal bağlantıları kaynak dosyaya göre çözer) | `tests/docs/links.test.js`: portal sayfaları + kök Markdown + giriş sayfalarındaki tüm göreli bağlantılar (70+) var olan dosyaya gidiyor       |
| Eksen etiketleri   | `format.notation: "compact"`; değer eksenleri varsayılan compact ("600 B", "2,5 Mn"), tooltip tam biçim                                    | `tests/core/format.test.js`, `tests/charts/option-builder.test.js`; dashboard ekran görüntüsünde üst üste binme yok                            |
| Açılış sayfası     | `index.html`: canlı grafik (kütüphanenin kendisiyle), özellik ızgarası, ekran görüntüleri, bağlantılar                                     | tarayıcıda hatasız; `links.test.js` kapsar                                                                                                     |
| Ekran görüntüleri  | `deno task shots` (`scripts/screenshots.js`, headless Chromium, sahte API dâhil) → `docs/assets/screenshots/*.png` (7 dosya, 984 KB)       | README ve açılış sayfasında kullanılıyor                                                                                                       |
| README             | İngilizce `README.md` (ön kapı), Türkçe `README.tr.md`; dashboard JSON örneği gerçek şemaya karşı doğrulandı                               | `validate` + `resolveComponent` ile betik doğrulaması                                                                                          |
| GitHub Pages       | `pages.yml`: `main` push'unda depo + taze `dist/` statik site olarak yayınlanır                                                            | Düz statik sunucuda (`@std/http/file-server`) denendi: dashboard örneği uyarı bandı gösteriyor, grafik örneği temiz, portal bağlantıları doğru |
| Statik barındırma  | `examples/assets/mock-banner.js`: sahte API yoksa tek uyarı bandı (dashboard, datasource, designer)                                        | yukarıdaki deneme                                                                                                                              |
| CI görsel testleri | `--visual-soft`: Linux'ta görüntü farkları uyarı, DOM baseline'ları zorunlu; Linux baseline kaydı belgelendi                               | `scripts/browser-test.js`, `ci.yml`                                                                                                            |
| Topluluk dosyaları | `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1 uyarlaması), `.github/dependabot.yml` (Actions)                                             | –                                                                                                                                              |
| Ortak kod          | `scripts/chromium.js`: tarayıcı bulma ve headless bayrakları `browser-test.js` ve `screenshots.js` tarafından paylaşılır                   | `deno task ci`                                                                                                                                 |

Sonuç: `deno task ci` 206/206 Deno testi; headless Chromium 261/261; pencereli Chromium 261/261;
`release:check` geçti. Depoda uzak adres olmadığı için badge'ler ve `package.json`
`repository`/`homepage` alanları GitHub URL'si bilinince eklenecek.

Rakiplerle (örn. Metabase, Superset, AG Grid, Tabulator, ECharts) karşılaştırıldığında bu tarihte
eksik olanlar (pivot tablo, daraltılmış TypeScript tipleri ve eklenti belgesi 0.2.0 ile kapatıldı,
bkz. [POST-RELEASE-0.2.0.md](POST-RELEASE-0.2.0.md)): pivot tablo, SQL/veritabanı bağlayıcıları
(tarayıcı kütüphanesi olduğu için bilinçli olarak yok), İngilizce dokümantasyon portalı, bileşen
bazında daraltılmış TypeScript tipleri, eklenti (plugin) API'si belgesi, Node.js/sunucu tarafı
render.
