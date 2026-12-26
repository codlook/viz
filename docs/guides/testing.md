# Test

Codlook Chart'ta test edilmemiş özellik "bitmiş" sayılmaz. Her modülün saf (DOM'suz) katmanı Deno
altında, DOM'a bağlı katmanı gerçek tarayıcıda test edilir; aynı test dosyaları iki ortamda da
çalışır.

## Komutlar

```sh
deno task test          # Deno testleri (tarayıcı testleri "ignored" olarak raporlanır)
deno task check         # JSDoc tip denetimi (strict, checkJs) – src, tests, scripts, docs/assets
deno lint               # lint
deno fmt --check        # biçim
deno task vendor:verify # vendor SHA-256 doğrulaması
deno task size          # kaynak boyutu bütçesi (ham + gzip)
deno task coverage      # Deno testleri kapsam raporu (src/)
deno task audit         # vendor paketlerini OSV açık veritabanına sorar
deno task ci            # fmt:check + lint + check + test + vendor:verify + size
```

Tarayıcı testleri için sunucuyu başlatıp `http://localhost:4173/tests/` adresini açın;
`tests/manifest.js` listesindeki tüm dosyalar yüklenir ve sonuç sayfanın üstünde özetlenir.

## Test harness'i

`tests/harness.js` küçük ve bağımlılıksızdır:

```js
import { assert, test } from "../harness.js";

test("pure: sum aggregates", () => {
  assert.equal(aggregate(rows, [{ field: "a", fn: "sum", as: "a" }])[0].a, 6);
});

test.browser("dom: table renders rows", async () => {
  const el = document.createElement("div");
  document.body.append(el);
  const h = render(el, { type: "table", data: rows });
  await h.ready;
  assert.equal(el.querySelectorAll("tbody tr").length, 3);
  h.destroy();
  el.remove();
});
```

`test` her iki ortamda, `test.browser` yalnızca tarayıcıda çalışır (Deno'da `ignore` ile
raporlanır). `assert`: `ok`, `equal`, `notEqual`, `deepEqual`, `close`, `throws`, `rejects`,
`match`.

## Kapsam

| Alan        | Deno                                                                              | Tarayıcı                                                                                 |
| ----------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Core        | safe, schema, events, format, expression, data pipeline, migrate, theme, registry | render/handle, sanitize                                                                  |
| Charts      | option-builder (spec → ECharts seçeneği)                                          | gerçek ECharts çizimi, olaylar, export                                                   |
| DataGrid    | model (sıralama, filtre, gruplama, sayfalama)                                     | sanal kaydırma, düzenleme, seçim, pano, detail                                           |
| Finance     | decimal, money, tax, ledger, entegrasyon (gerçek fatura senaryoları)              | –                                                                                        |
| Reports     | model (bölümler, sayfa sonları)                                                   | araç çubuğu, PDF/Excel/HTML üretimi                                                      |
| Maps        | model (koordinat, skala, birleştirme)                                             | Leaflet katmanları, choropleth, olaylar                                                  |
| DataSource  | rest, graphql, websocket (sahte fetch/soket)                                      | sahte API ile uçtan uca (`live.browser.test.js`)                                         |
| Dashboard   | layout (compact, collision, scale)                                                | sürükle/boyutlandır, filtreler, çapraz filtre, sayfalar                                  |
| Designer    | model, history, forms, library                                                    | palet/sürükle-bırak, özellik paneli, JSON, önizleme, depolama                            |
| Docs        | markdown, search, içerik doğrulama (tüm JSON örnekleri şemaya karşı)              | portal: yönlendirme, canlı örnek, arama, tema, tüm sayfalar                              |
| Güvenlik    | ifade kaçışları, URL şemaları, prototip kirliliği, bozuk JSON (`tests/security/`) | 43 yüklük XSS korpusu, canary ile her bileşen ve rapor export                            |
| Entegrasyon | –                                                                                 | REST/GraphQL → tablo/grafik/stat, dashboard filtre, rapor → PDF/XLSX, designer uçtan uca |
| Görsel      | –                                                                                 | grafik PNG küçük resimleri, tablo/dashboard/rapor DOM özetleri (`tests/visual/`)         |
| Mimari      | modül sınırları, dinamik import, yasak API'ler, şema zorunluluğu                  | –                                                                                        |

Güncel sayım (0.1.0): Deno 203 test, tarayıcı 259 test (headless Chromium ile
`deno task test:browser`); tamamı yeşil.

Sahte API (`scripts/mock-api.js`) REST sayfalama, GraphQL, WebSocket ve hata senaryolarını
deterministik verir; tarayıcı testleri gerçek `fetch` ve `WebSocket` ile çalışır.

## Dokümantasyon doğrulaması

`tests/docs/content.test.js`, bu portaldaki **her** JSON örneğini (iç içe bileşenler dahil) gerçek
şemalara karşı doğrular, her iç bağlantının bir sayfaya ve başlığa gittiğini, her `cc-schema`
bloğunun kayıtlı bir türe işaret ettiğini denetler. Böylece belgeler kütüphanenin desteklemediği bir
özelliği gösteremez.

## Görsel regresyon

`tests/visual/visual.browser.test.js` grafikleri gerçek PNG export'unun 32×18 gri tonlu küçük
resmiyle (ortalama fark ≤ 6, "çok değişen" piksel ≤ %3), tablo/dashboard/raporu ise kimlik ve satır
içi stil içermeyen normalize bir DOM yapı özetinin FNV-1a hash'iyle karşılaştırır. Referanslar
`tests/visual/baselines.js` içindedir. Bilerek yapılan bir görünüm değişikliğinden sonra
`http://localhost:4173/tests/?visual=record` açılır, konsolda `window.__visualSignatures` kopyalanıp
dosyaya yazılır. Küçük resim yaklaşımı yazı tipi/antialias farklarına toleranslıdır; farklı işletim
sistemlerinde baseline'ın yenilenmesi gerekebilir.

## Güvenlik testleri

`tests/security/` altındaki paket her XSS yükünü bir canary (`window.__xss`) ile çalıştırır: yük
sanitizer'dan, `text`/`html`/`stat`/`table` bileşenlerinden, grafik tooltip'inden, rapor DOM ve HTML
export'undan ve dashboard filtre/başlıklarından geçirilir; canary bir kez bile tetiklenirse test
düşer. Ayrıntı: [Güvenlik](#/security).

## Yeni test ekleme

1. `tests/<modül>/<ad>.test.js` (saf) ya da `<ad>.browser.test.js` (DOM) oluşturun.
2. Tarayıcıda çalışacaksa `tests/manifest.js` listesine ekleyin.
3. `deno task ci` yeşil olmadan değişiklik tamamlanmış sayılmaz.

## Performans testleri

`benchmarks/*.html` sayfaları `window.runBenchmark()` ile ölçer ve sonuçları tabloya yazar; faz
raporları yalnızca bu ölçümleri aktarır. Bkz. [Performans](#/performance).
