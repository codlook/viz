# Katkı Rehberi

## Gereksinimler

Yalnızca Deno (2.x) gerekir. Node.js, npm veya herhangi bir paket kurulumu yoktur.

```powershell
winget install DenoLand.Deno
```

## Komutlar

| Komut                     | Açıklama                                                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deno task serve`         | Depoyu `http://localhost:4173` adresinde sunar (ES modülleri `file://` ile çalışmaz)                                                                                                  |
| `deno task test`          | Mantık testlerini Deno'da koşar                                                                                                                                                       |
| `deno task lint`          | Lint                                                                                                                                                                                  |
| `deno task fmt`           | Biçimlendirme                                                                                                                                                                         |
| `deno task check`         | JSDoc tip denetimi                                                                                                                                                                    |
| `deno task vendor:sync`   | `vendor/manifest.json`'daki dosyaları indirir ve lock yazar                                                                                                                           |
| `deno task vendor:verify` | Vendor dosyalarının SHA-256 özetlerini doğrular                                                                                                                                       |
| `deno task size`          | Modül başına byte boyutlarını raporlar                                                                                                                                                |
| `deno task ci`            | fmt:check + lint + check + test + vendor:verify + size                                                                                                                                |
| `deno task test:browser`  | Tarayıcı testlerini headless Chromium'da koşar (kendi sunucusunu açar); `--record-visual` görsel baseline'ları yeniler; `"--url=/tests/?trace=1"` en çok zaman tüketen testleri yazar |
| `deno task coverage`      | Deno kapsam raporu                                                                                                                                                                    |
| `deno task audit`         | Vendor paketlerini OSV açık veritabanına sorar                                                                                                                                        |
| `deno task build`         | `dist/` üretir (minified ESM, tek dosya, vendor kopyası, `.d.ts`, SRI)                                                                                                                |
| `deno task release:check` | Sürüm tutarlılığı ve paket bütünlüğü                                                                                                                                                  |
| `deno task pack`          | npm tarball (`release/`)                                                                                                                                                              |
| `deno task shots`         | README ve açılış sayfası ekran görüntülerini headless Chromium ile yeniler (`docs/assets/screenshots/`)                                                                               |

Tarayıcı testleri: `deno task serve` sonrası `http://localhost:4173/tests/` adresini açın.

## Kurallar

- Kod ve yorumlar İngilizce, geliştirme raporları ve dokümantasyon Türkçe.
- Her yeni özellik testiyle gelir. Test edilmemiş özellik tamamlanmış sayılmaz.
- Yeni bağımlılık eklemeden önce LICENSE-AUDIT.md ve ARCHITECTURE.md güncellenir; MIT ile uyumsuz
  lisans kabul edilmez.
- `eval`, `new Function`, `innerHTML` ile ham veri yazımı yasaktır.
- Hatalar yutulmaz; `CodlookVizError` ile fırlatılır veya `error` olayı yayınlanır.
- Commit mesajları Conventional Commits biçimindedir (`feat(core): ...`, `fix(datagrid): ...`).

## Statik site ve bağlantılar

- `.github/workflows/pages.yml` her `main` push'unda depoyu (açılış sayfası, portal, örnekler,
  testler, benchmark'lar ve taze bir `dist/`) GitHub Pages'e yayınlar. Sahte API'ye bağımlı örnekler
  statik barındırmada `examples/assets/mock-banner.js` ile uyarı gösterir.
- `tests/docs/links.test.js` portal sayfaları, kök Markdown dosyaları ve giriş sayfalarındaki her
  göreli bağlantının var olan bir dosyaya gittiğini doğrular; Markdown bağlantıları portalın yaptığı
  gibi kaynak dosyaya göre çözülür (`docs/guides/x.md` içinden `../../examples/`).
- Headless koşucu sanal zamanla çalışır (`--virtual-time-budget`, varsayılan 600 s): beklemeler
  ileri sarılır, paket ~6 s duvar saatinde biter. "No summary found" görürseniz sayfa bütçeyi
  tüketmiştir; `"--url=/tests/?trace=1"` ile hangi testin zaman yediğini görün, uzun zamanlayıcı
  bırakan testi düzeltin.
- Dokümantasyon çok dillidir: her `docs/guides/<id>.md` (Türkçe) için `docs/guides/<id>.en.md`
  (İngilizce) bulunur ve `tests/docs/content.test.js` ikisinin aynı başlık/kod bloğu dizilimine
  sahip olmasını şart koşar. Bir rehberi değiştirirken diğer dildeki dosyayı da güncelleyin; kod
  bloklarında anahtar ve veri değerleri aynı kalır, yalnızca görünür etiketler çevrilir. Başka bir
  dil için `docs/guides/<id>.<kod>.md` isteğe bağlıdır; olmayan sayfa İngilizce, o da yoksa Türkçe
  gösterilir. Kök belgeler (CHANGELOG, ROADMAP, …) yalnızca Türkçedir ve portalda uyarıyla
  gösterilir.
- Site metinleri (açılış sayfası, örnekler, benchmark'lar, portal kabuğu, gezinme çubuğu) Türkçe
  yazılır ve işaretlemede `data-i18n` (metin; `data-i18n="title"` gibi öznitelikler;
  `data-i18n="html"` satır içi etiketli paragraflar), betiklerde `t("…")` ile işaretlenir. Çeviriler
  `docs/i18n/<kod>.json` sözlüklerindedir (Türkçe metin → çeviri, yer tutucu `{0}`); `deno task
  i18n` eksik ve kullanılmayan girdileri raporlar, `--write` ekler ve siler, `tests/docs/i18n.test.js`
  aynı denetimi CI'da koşar. Yeni dil: `docs/assets/i18n.js` içindeki `LANGUAGES`'a bir satır ve
  sözlük dosyası; kütüphane arayüzü için `src/<modül>/messages.js` dosyalarına aynı anahtarlarla bir
  dil bloğu (ya da uygulamadan `addLanguage`).
- Eklenti noktaları (`registerComponent`, `registerDataSource`, …) için örnekler
  `docs/guides/plugins.md`'de; `tests/core/plugins.test.js` aynı örnekleri çalıştırır, rehberi
  değiştirirseniz testi de güncelleyin.
- Görsel regresyon: CI (Linux) `--visual-soft` ile koşar ve görüntü farklarını uyarı olarak yazar;
  Windows'ta baseline'lar zorunludur. Linux baseline'ı kaydetmek için Linux'ta
  `deno task test:browser --record-visual` çalıştırıp dosyayı commit edin.

## Sürüm çıkarma

0. İlk GitHub push'unda `package.json` içine `repository`, `homepage` ve `bugs` alanlarını depo
   adresiyle ekleyin; README rozetleri ve CDN örnekleri aynı adresi kullanır.
1. `package.json`, `deno.json` ve `src/core/index.js` içindeki `VERSION` aynı semver değerine
   getirilir; `CHANGELOG.md`'de `[Unreleased]` altındakiler `## [x.y.z] - tarih` bölümüne taşınır;
   `RELEASE-NOTES.md` güncellenir.
2. `deno task ci && deno task test:browser && deno task audit && deno task build && deno task release:check`
   yeşil olmalıdır. Başarısız testle sürüm yayınlanmaz.
3. `git tag vx.y.z && git push --tags`: `release.yml` iş akışı aynı denetimleri koşar, `dist/` ve
   tarball'ı GitHub Release'e ekler. npm'e yayın `npm publish` ile (`prepack` build'i çalıştırır).
