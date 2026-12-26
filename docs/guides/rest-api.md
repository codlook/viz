# REST API

`rest` veri kaynağı herhangi bir HTTP/JSON (ya da CSV) uç noktasını veri hattına bağlar:
parametreler, gövde, kimlik sağlayıcıları, zaman aşımı, üstel geri çekilmeli yeniden deneme, yanıt
eşleme, üç sayfalama modu, TTL önbellek, eş zamanlı istek tekilleştirme ve periyodik yenileme.

## Temel kullanım

```json live
{
  "type": "table",
  "title": "Satışlar (sahte API)",
  "datasource": {
    "type": "rest",
    "url": "/api/sales",
    "params": { "pageSize": 50 },
    "mapping": { "items": "data.items", "total": "data.total" }
  },
  "columns": [
    { "field": "date", "header": "Tarih", "type": "date" },
    { "field": "customer", "header": "Müşteri" },
    { "field": "region", "header": "Bölge" },
    {
      "field": "amount",
      "header": "Tutar",
      "type": "number",
      "format": "currency",
      "aggregate": "sum"
    }
  ],
  "pagination": true,
  "pageSize": 8,
  "showTotals": true
}
```

Bu portal `deno task serve` ile gelen sahte API'yi kullanır (`scripts/mock-api.js`: `/api/sales`,
`/api/sales/summary`, `/api/sales.csv`, `/api/notes`, `/graphql`, `/ws/ticks`).

## Seçenekler

| Anahtar                                           | Açıklama                                                                                                                                                                                            |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`                                             | Mutlak ya da göreli (`baseUrl` seçeneğine veya sayfaya göre). Yalnızca `http(s)`; `{{ params.x }}` şablonları çözülür                                                                               |
| `method`, `params`, `headers`, `body`, `bodyType` | `GET` varsayılan; `bodyType`: `json`, `form`, `text`                                                                                                                                                |
| `credentials`                                     | `omit`, `same-origin`, `include` (çerez tabanlı oturumlar)                                                                                                                                          |
| `auth`                                            | Sağlayıcı adı (`"api"`), `true` (varsayılan sağlayıcı) ya da `false`. **Kimlik bilgisi JSON'a yazılmaz**; spec'te `token`, `key`, `password` görülürse `SCHEMA_INVALID`                             |
| `timeout`                                         | ms, varsayılan 30000                                                                                                                                                                                |
| `retry`                                           | `false` ya da `{ attempts: 3, delay: 300, factor: 2, maxDelay: 10000, statuses: [408, 425, 429, 500, 502, 503, 504], methods: ["GET", "HEAD", "OPTIONS"], always }`; `Retry-After` başlığına uyulur |
| `cache`                                           | TTL ms (`60000`) ya da `{ ttl }`; aynı anahtarlı eş zamanlı istekler tek `fetch` paylaşır                                                                                                           |
| `refresh`                                         | Periyodik yenileme (ms)                                                                                                                                                                             |
| `responseType`                                    | `auto` (içerik türünden), `json`, `text`, `csv` (başlık satırlı CSV satırlara dönüşür)                                                                                                              |
| `mapping`                                         | Aşağıda                                                                                                                                                                                             |
| `pagination`                                      | Aşağıda                                                                                                                                                                                             |

## Yanıt eşleme

| Anahtar                      | Açıklama                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| `items`                      | Satır dizisinin yolu: `"data.items"`, `"result.rows[].lines"` (`[]` iç dizileri düzleştirir) |
| `total`, `cursor`, `hasMore` | Toplam kayıt, sonraki sayfa imleci, devam bayrağı yolları                                    |
| `fields`                     | Çıktı alanı → öğe içindeki yol: `{ "musteri": "customer.name", "il": "address.city" }`       |
| `keepFields`                 | `fields` verildiğinde orijinal alanları da koru                                              |
| `transform`                  | Satır başına ifade; nesne döndürürse satırın yerini alır                                     |

```json fragment
{
  "type": "rest",
  "url": "/api/orders",
  "mapping": {
    "items": "data.orders[].lines",
    "fields": { "siparis": "orderNo", "urun": "product.name", "tutar": "qty * unitPrice" },
    "total": "data.total"
  }
}
```

## Kimlik doğrulama

Sağlayıcılar `render()` seçeneklerinde yaşar:

```js
render("#app", spec, {
  auth: {
    api: { type: "bearer", token: await getToken() },
    legacy: { type: "apiKey", key: "…", name: "X-API-Key", in: "header" },
    basicSvc: { type: "basic", username: "u", password: "p" },
    custom: async (spec) => ({ Authorization: `Bearer ${await refresh()}` }),
  },
});
```

Spec yalnızca sağlayıcının **adını** taşır: `"auth": "api"`. Tek sağlayıcı için
`auth: { type: "bearer", token }` doğrudan verilebilir ve spec'te `auth: true` yazılır. Fonksiyon
sağlayıcılar her istekte çağrılır; süresi dolan token'ları yenilemek için uygundur.

## Sayfalama

| Mod                   | Davranış                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `client` (varsayılan) | Tek istek; sayfalama, sıralama ve filtre istemcide                                                                       |
| `all`                 | `page`/`offset`/`cursor` türüne göre sayfaları `maxPages` (100) sınırına kadar izler ve birleştirir                      |
| `server`              | Bileşenin istediği sayfa için tek istek; sıralama/filtre/arama parametre olarak gider, `total` araç çubuğunda gösterilir |

```json fragment
{
  "type": "rest",
  "url": "/api/sales",
  "pagination": {
    "mode": "server",
    "type": "page",
    "pageSize": 25,
    "pageParam": "page",
    "sizeParam": "pageSize",
    "sortParam": "sort",
    "sortFormat": "{field}:{dir}",
    "searchParam": "q",
    "filterParams": true
  },
  "mapping": { "items": "data.items", "total": "data.total" }
}
```

İmleç tabanlı API'ler için `type: "cursor"`, `cursorParam` ve `mapping.cursor`; offset için
`type: "offset"`, `offsetParam`/`limitParam`. Parametrelerin konumunu `in: "query" | "body"`
belirler.

### Sunucu tarafı tablo

```json live
{
  "type": "table",
  "title": "Sunucu tarafı sayfalama",
  "datasource": {
    "type": "rest",
    "url": "/api/sales",
    "pagination": { "mode": "server", "pageSize": 10, "sortParam": "sort", "searchParam": "q" },
    "mapping": { "items": "data.items", "total": "data.total" }
  },
  "columns": [
    { "field": "date", "header": "Tarih", "type": "date" },
    { "field": "customer", "header": "Müşteri" },
    { "field": "amount", "header": "Tutar", "type": "number", "format": "currency" }
  ],
  "pagination": true,
  "searchable": true
}
```

## Hatalar

HTTP 4xx/5xx, zaman aşımı ve ağ hataları `DATASOURCE_FAILED` olarak bileşende gösterilir ve
`onError`'a iletilir (`details.status`, `details.url`). Güvensiz URL'ler (`javascript:`, `file:`)
`UNSAFE_URL` ile reddedilir. `retry` olayı her yeniden denemede yayımlanır.

## Programatik kullanım

```js
import { fetchRest } from "./src/datasource/rest.js";
const { rows, meta } = await fetchRest({ spec: { url: "/api/sales" }, scope: {}, ctx });
```

## Şema

```cc-schema datasource:rest
```
