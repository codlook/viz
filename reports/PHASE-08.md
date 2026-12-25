# PHASE 8 – DataSource & Dashboard

Tarih: 25.12.2026 · Durum: tamamlandı · Önceki faz: [PHASE-07.md](PHASE-07.md)

## 1. Yapılan işler

### 1.1 Veri kaynağı motoru (`src/datasource/`)

| Dosya          | Görev                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `http.js`      | Ortak HTTP katmanı: güvenli URL kurma (http(s) dışı reddedilir, göreli URL `baseUrl`/sayfa köküne çözülür), **kimlik doğrulama sağlayıcıları** (`bearer`, `apiKey` header/query, `basic`, `custom`, async fonksiyon, adlandırılmış sağlayıcı haritası; spec içinde `token/key/password` görülürse `SCHEMA_INVALID`), zaman aşımı + **üstel geri çekilmeli yeniden deneme** (`Retry-After` dikkate alınır, yalnızca idempotent metotlar), yanıt ayrıştırma (JSON / metin / **CSV**), **yanıt eşleme** (`items`, `total`, `cursor`, `hasMore`, `fields` ile iç içe alan düzleştirme, `transform` ifadesi, `a.b[].c` dizi düzleştirme), **eş zamanlı istek tekilleştirme** (bir çağıran iptal edince diğerleri etkilenmez) ve **TTL önbellek** |
| `paging.js`    | Sayfalama stratejisi: `client` (tek istek), `all` (page/offset/cursor ile tümünü çek, `maxPages` güvencesi), `server` (bileşenin `query` durumu: sayfa, boyut, sıralama, kolon filtreleri, arama → parametre/değişken)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `rest.js`      | GET/POST/PUT/PATCH/DELETE, params, headers, body (`json`/`form`/`text`), `credentials`, `responseType`, `pagination`, `mapping`, `cache`, `retry`, `timeout`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `graphql.js`   | POST `{query, variables, operationName}`, `errors` dizisi → `DATASOURCE_FAILED` (`allowPartial` ile kısmi veri), **Relay connection** otomatik tanıma (`edges[].node`, `pageInfo`), imleç/offset/sayfa sayfalama değişkenlerle, mutation'lar yeniden denenmez ve önbelleğe girmez                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `websocket.js` | Canlı akış: `append` / `replace` / `upsert(key)`, `maxRows`, `throttle` ile toplu güncelleme, `send` açılış mesajı, `eventField`/`eventFilter`, üstel geri çekilmeli yeniden bağlanma, `ws/wss` dışı URL reddi; `WebSocket` sınıfı test için enjekte edilebilir                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

Çekirdek değişiklikleri:

- `RenderContext.resolveData(spec, signal, extra)` – `extra.query` sunucu tarafı sayfalama kapsamı;
  adlandırılmış kaynak önbelleği sorguya göre anahtarlanır. Adaptör şeması varsa enterpolasyon
  sonrası doğrulanır.
- `RenderContext.subscribe(spec, onData, onError)` – adaptör `subscribe` (websocket) ya da herhangi
  bir kaynakta `refresh: ms` yoklaması.
- `Component.setData(rows, meta)`, `refetch()`, `isServerSide()`, `startLive()`; datasource'u
  `{{ filters.x }}` ile şablonlanmış bileşenler filtre değişiminde **yeniden çeker**, diğerleri
  yalnızca pipeline'ı yeniden çalıştırır.
- `Handle.update({ theme })` temayı yeniden uygular.
- DataGrid: `pagination.mode: "server"` kaynaklarda sayfa/sıralama/arama/kolon filtresi değişimi
  sunucuya gider (`page`, `pageSize`, `sort`, `q`, `<alan>` parametreleri); yerel pipeline bu
  adımları atlar, sayfalayıcı sunucu toplamını gösterir.

### 1.2 Dashboard motoru (`src/dashboard/`)

| Dosya          | Görev                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout.js`    | **Saf** grid matematiği: otomatik yerleştirme (ilk boş yuva), çarpışma itme, yerçekimi (`compact`), `moveWidget` / `resizeWidget` (min/max/sütun sınırı, statik bileşenler engel), **duyarlı ölçekleme** (`scaleLayout`: tek sütunda yığ, az sütunda okuma sırasıyla yeniden akıt), `serializeLayout` / `applyLayout`, kesme noktası → sütun, piksel → hücre, şablon birleştirme (`{{ tpl.* }}`)                                                                                                                       |
| `filters.js`   | Filtre çubuğu modeli: varsayılan değerler, tarih aralığı ön ayarları (bugün … geçen yıl), seçenek listeleri (statik / satırlardan / adlandırılmış kaynaktan), aktif chip'ler, **enjekte edilen ifade filtreleri**, çapraz filtre yaması                                                                                                                                                                                                                                                                                |
| `component.js` | DOM/olay katmanı: CSS grid (`grid-column/row`), sayfalar (sekmeler), filtre çubuğu (select, çoklu seçim açılır paneli, metin, sayı, tarih, tarih aralığı + ön ayar), araç çubuğu (Yenile, Düzenle, Kaydet, Sıfırla, JSON, tam ekran), bileşen menüsü (yenile, tam ekran, PNG/CSV, kaldır), pointer tabanlı sürükle/boyutlandır (hayalet önizleme), `localStorage`/`sessionStorage` kalıcılığı, periyodik `refresh`, `addWidget/removeWidget/getLayout/setLayout/setPage/setEditable/refreshAll` API'si, `export("json" |
| `schema.js`    | `dashboard`, widget, filtre ve sayfa şemaları                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Global filtre tasarımı: her bileşenin pipeline'ına
`isEmpty(filters.region) || !in("region", keys(row)) || string(row.region) == string(filters.region)`
biçiminde **alan-duyarlı** ifade filtreleri enjekte edilir; satırında o alan olmayan bileşen (ör.
bölge özeti) tarih filtresinden etkilenmez, `apply: true` ile zorlanabilir, `apply: false` ile
yalnızca kapsama açılır. Spec `filters.` içerdiği için çekirdek `setFilters` sonrası bileşeni
kendiliğinden yeniden hesaplar; sunucu parametresi `{{ filters.x }}` kullananlar yeniden çeker.
Grafik/harita tıklaması (`click` olayındaki `field` + `name`) tanımlı bir filtre alanına denk
geliyorsa **çapraz filtre** olarak aç/kapa yapılır.

### 1.3 Geliştirme sunucusu sahte API'si (`scripts/mock-api.js`)

Deterministik 2.400 satış kaydı: `/api/sales` (sayfa), `/api/sales/offset`, `/api/sales/cursor`,
`/api/sales/summary?by=`, `/api/secure/sales` (Bearer/API key), `/api/flaky` (her 3. istek başarılı,
503 + Retry-After), `/api/slow?ms=`, `/api/sales.csv`, `/api/notes`; `POST /graphql` (regions, Relay
`sales` connection, notes, `addNote` mutation, hata örneği); `/ws/ticks` WebSocket fiyat akışı
(abonelik mesajı destekli). Yalnızca geliştirme içindir; kütüphane hiçbir backend'e bağımlı
değildir.

## 2. Değişen / eklenen dosyalar

| Dosya                                                                                                                                                                                                                   | Değişiklik                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `src/datasource/{http,paging}.js`                                                                                                                                                                                       | **yeni**                                                                                     |
| `src/datasource/{rest,graphql,websocket}.js`                                                                                                                                                                            | yer tutucular gerçek adaptörlerle değiştirildi                                               |
| `src/dashboard/{schema,layout,filters,component}.js`, `src/dashboard/index.js`                                                                                                                                          | **yeni** (yer tutucu değiştirildi)                                                           |
| `src/core/context.js`, `src/core/component.js`, `src/core/render.js`, `src/core/registry.js`                                                                                                                            | sorgu kapsamı, `subscribe`, `refetch`, `setData(rows, meta)`, tema güncelleme, tip tanımları |
| `src/datagrid/component.js`                                                                                                                                                                                             | sunucu tarafı `requery()` / `serverPaging()`                                                 |
| `scripts/mock-api.js` (**yeni**), `scripts/serve.js`                                                                                                                                                                    | sahte API                                                                                    |
| `tests/datasource/{rest,graphql,websocket}.test.js` (24 test), `tests/datasource/live.browser.test.js` (4), `tests/dashboard/layout.test.js` (10), `tests/dashboard/dashboard.browser.test.js` (4), `tests/manifest.js` | **yeni**                                                                                     |
| `examples/dashboard.html`, `examples/datasource.html`, `benchmarks/dashboard.html`                                                                                                                                      | **yeni**                                                                                     |
| `ARCHITECTURE.md`, `ROADMAP.md`, `CHANGELOG.md`, `README.md`, `reports/PHASE-08.md`                                                                                                                                     | güncellendi                                                                                  |

Yeni çalışma zamanı bağımlılığı eklenmedi; `LICENSE-AUDIT.md` değişmedi.

## 3. Test sonuçları

```
deno task ci   → fmt:check ✓, lint ✓, check ✓, test: 152 passed | 0 failed | 35 ignored (tarayıcı), vendor:verify ✓
tarayıcı       → http://localhost:4173/tests/  187 passed, 0 failed, 187 total
```

Birim testleri (Deno, sahte `fetch`/`WebSocket`): URL/param/auth kurma, retry zamanlaması ve
`Retry-After`, POST/404 için retry yok, ağ hatasında retry, zaman aşımı ve iptal, eşleme/CSV/`[]`
düzleştirme, sayfalama (page/offset/cursor, `maxPages`), sunucu modu parametreleri, tekilleştirme +
iptal izolasyonu, GraphQL hata/kısmi veri/mutation/connection/iç içe eşleme/sunucu değişkenleri,
WebSocket birleştirme modları, mesaj ayrıştırma, throttle, yeniden bağlanma, abonelik iptali;
yerleşim yerleştirme/çarpışma/yerçekimi/taşıma/boyutlandırma/ölçekleme/serileştirme/şablon; filtre
varsayılanları/ön ayarlar/chip'ler/çapraz filtre; enjekte filtrelerin pipeline üzerinde davranışı.

Tarayıcı testleri: dashboard grid + şablon + filtre + chip + `exportModel`; düzenleme modu (sentetik
pointer sürükleme ve boyutlandırma, statik engel, `layout` olayları, localStorage kaydet/geri
yükle/sıfırla, `addWidget`/`removeWidget`, JSON export); duyarlı sütunlar, sayfalar, çapraz filtre →
REST yeniden çekme, periyodik yenileme; sunucu tarafı sayfalı tablo (sayfa/sıralama/arama
parametreleri). **Canlı entegrasyon** (sahte API'ye gerçek istekler): tüm sayfalar + CSV, Bearer/API
key/fonksiyon sağlayıcıları ve 401, flaky retry, zaman aşımı, GraphQL
değişkenler/connection/mutation/hata, WebSocket akışı ve destroy sonrası sessizlik.

## 4. Performans (ölçülmüş, `benchmarks/dashboard.html`, görünür sekme, 3 tekrar medyanı)

| Senaryo                                                                       | Boyut                   |                     Süre |
| ----------------------------------------------------------------------------- | ----------------------- | -----------------------: |
| Dashboard render → ready (stat + bar chart karışımı, 10.000 satır paylaşımlı) | 12 bileşen              |                   160 ms |
|                                                                               | 24 bileşen              |                   305 ms |
|                                                                               | 48 bileşen              |                   588 ms |
| Filtre değişimi → tüm bileşenler yeniden hesap + çizim                        | 24 bileşen × 10k satır  |                   353 ms |
| Enjekte edilen 3 ifade filtresinin saf pipeline maliyeti                      | 10.000 satır            |                   7,6 ms |
| Yerleşim: `moveWidget` + `compact`                                            | 200 bileşen × 50 taşıma | 840 ms (≈17 ms / taşıma) |
| REST `mode: all` (sahte fetch, 100 sayfa × 100 satır, alan eşlemeli)          | 10.000 satır            |                    18 ms |
| Gerçek sahte API: `/api/sales` 5 sayfa × 500 satır (örnek sayfa)              | 2.400 satır             |                   247 ms |

Kaynak boyutu: `datasource` 53,0 KB, `dashboard` 72,7 KB (yalnızca kullanılınca yüklenir).

## 5. Eksikler / bilinen sınırlar

- Sunucu tarafı **gruplama** parametre olarak gönderilmez (gruplama istemcide yapılır; sunucu
  özetleri için `/summary` benzeri ayrı kaynak kullanılır).
- Yerleşim motoru çarpışma kontrolü O(n²); 200+ bileşende sürükleme adımı ≈17 ms. Tipik panolarda
  (≤48) sorun değil.
- Çapraz filtre yalnızca `click` olayında `field` + `name` bildiren bileşenlerden (chart, map)
  gelir; tablo satır seçimi çapraz filtre üretmez.
- Düzenleme modu daima temel sütun sayısına geçer (dar ekranda hücreler küçülür); kesme noktası
  başına ayrı yerleşim kaydı yoktur.
- Tarayıcı testlerinde `ResizeObserver` arka plan sekmesinde geç tetiklenebildiğinden duyarlı test
  `onGridResize()` çağrısıyla desteklenir.
- Dashboard içinde dashboard (iç içe) test edilmedi.

## 6. Sonraki faz: PHASE 9 – Designer

Bileşen kütüphanesi paleti, dashboard düzenleme modunun üzerine sürükle-bırak ile yeni bileşen
ekleme, özellik paneli (şema tabanlı form), canlı önizleme, JSON içe/dışa aktarma, geri al/yinele,
rapor tasarımcısı (bölüm/sayfa yapısı), şablon galerisi.
