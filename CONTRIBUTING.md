# Katkı Rehberi

## Gereksinimler

Yalnızca Deno (2.x) gerekir. Node.js, npm veya herhangi bir paket kurulumu yoktur.

```powershell
winget install DenoLand.Deno
```

## Komutlar

| Komut                     | Açıklama                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `deno task serve`         | Depoyu `http://localhost:4173` adresinde sunar (ES modülleri `file://` ile çalışmaz)                                   |
| `deno task test`          | Mantık testlerini Deno'da koşar                                                                                        |
| `deno task lint`          | Lint                                                                                                                   |
| `deno task fmt`           | Biçimlendirme                                                                                                          |
| `deno task check`         | JSDoc tip denetimi                                                                                                     |
| `deno task vendor:sync`   | `vendor/manifest.json`'daki dosyaları indirir ve lock yazar                                                            |
| `deno task vendor:verify` | Vendor dosyalarının SHA-256 özetlerini doğrular                                                                        |
| `deno task size`          | Modül başına byte boyutlarını raporlar                                                                                 |
| `deno task ci`            | fmt:check + lint + check + test + vendor:verify + size                                                                 |
| `deno task test:browser`  | Tarayıcı testlerini headless Chromium'da koşar (kendi sunucusunu açar); `--record-visual` görsel baseline'ları yeniler |
| `deno task coverage`      | Deno kapsam raporu                                                                                                     |
| `deno task audit`         | Vendor paketlerini OSV açık veritabanına sorar                                                                         |
| `deno task build`         | `dist/` üretir (minified ESM, tek dosya, vendor kopyası, `.d.ts`, SRI)                                                 |
| `deno task release:check` | Sürüm tutarlılığı ve paket bütünlüğü                                                                                   |
| `deno task pack`          | npm tarball (`release/`)                                                                                               |

Tarayıcı testleri: `deno task serve` sonrası `http://localhost:4173/tests/` adresini açın.

## Kurallar

- Kod ve yorumlar İngilizce, geliştirme raporları ve dokümantasyon Türkçe.
- Her yeni özellik testiyle gelir. Test edilmemiş özellik tamamlanmış sayılmaz.
- Yeni bağımlılık eklemeden önce LICENSE-AUDIT.md ve ARCHITECTURE.md güncellenir; MIT ile uyumsuz
  lisans kabul edilmez.
- `eval`, `new Function`, `innerHTML` ile ham veri yazımı yasaktır.
- Hatalar yutulmaz; `LookChartError` ile fırlatılır veya `error` olayı yayınlanır.
- Commit mesajları Conventional Commits biçimindedir (`feat(core): ...`, `fix(datagrid): ...`).

## Sürüm çıkarma

1. `package.json`, `deno.json` ve `src/core/index.js` içindeki `VERSION` aynı semver değerine
   getirilir; `CHANGELOG.md`'de `[Unreleased]` altındakiler `## [x.y.z] - tarih` bölümüne taşınır;
   `RELEASE-NOTES.md` güncellenir.
2. `deno task ci && deno task test:browser && deno task audit && deno task build && deno task release:check`
   yeşil olmalıdır. Başarısız testle sürüm yayınlanmaz.
3. `git tag vx.y.z && git push --tags`: `release.yml` iş akışı aynı denetimleri koşar, `dist/` ve
   tarball'ı GitHub Release'e ekler. npm'e yayın `npm publish` ile (`prepack` build'i çalıştırır).
