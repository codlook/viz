# Veri Kaynakları

Codlook Chart'ta veri üç yoldan gelir: satır içi `data`, bir `datasource` nesnesi ya da `datasources`
haritasındaki adlandırılmış kaynak. Kaynaklar **adaptörlerdir**; `rest`, `graphql` ve `websocket`
yerleşiktir, `registerDataSource` ile yenileri eklenir. Hangi kaynak olursa olsun satırlar aynı veri
hattından geçer.

## Adlandırılmış kaynaklar

Bir rapor ya da dashboard birden çok kaynağı tanımlar; bileşenler ada göre seçer. Aynı adı kullanan
bileşenler tek isteği paylaşır.

```json live stack
{
  "type": "row",
  "datasources": {
    "satislar": {
      "type": "rest",
      "url": "/api/sales",
      "params": { "pageSize": 100 },
      "mapping": { "items": "data.items" }
    },
    "ozet": {
      "type": "rest",
      "url": "/api/sales/summary",
      "params": { "by": "region" },
      "mapping": { "items": "data" }
    }
  },
  "components": [
    { "type": "stat", "datasource": "satislar", "label": "Satış satırı", "fn": "count" },
    {
      "type": "stat",
      "datasource": "satislar",
      "label": "Toplam",
      "field": "amount",
      "fn": "sum",
      "format": "currency"
    },
    {
      "type": "chart",
      "datasource": "ozet",
      "chart": "donut",
      "nameField": "region",
      "valueField": "amount",
      "height": 200,
      "animation": false
    }
  ]
}
```

## Statik ve işlev kaynakları

```js
import { registerDataSource } from "./src/index.js";

registerDataSource("indexeddb", {
  schema: {
    type: "object",
    required: ["store"],
    properties: { type: { const: "indexeddb" }, store: { type: "string" } },
  },
  async fetch({ spec, scope, signal, ctx }) {
    const rows = await readStore(spec.store, signal);
    return { rows, meta: { total: rows.length } };
  },
});
```

Bir adaptör `fetch({ spec, scope, signal, ctx })` → `{ rows, meta }` döndürür;
`subscribe(args, onData, onError)` tanımlarsa canlı akış sağlar ve abonelikten çıkma fonksiyonu
döndürmelidir. `scope`, sunucu tarafı sayfalama için `query` (sayfa, sıralama, filtre, arama),
`params` ve `filters` taşır.

## WebSocket

`websocket` kaynağı canlı satır akışı sağlar: bağlantı açılınca `send` mesajını yollar, gelen
mesajları satırlara çevirir, `throttle` penceresinde toplar ve `mode`'a göre birleştirir.

| Anahtar                     | Açıklama                                                    |
| --------------------------- | ----------------------------------------------------------- |
| `url`                       | `ws(s)://` ya da `http(s)://` (yükseltilir)                 |
| `protocols`, `send`         | Alt protokol ve açılış mesajı (nesne → JSON)                |
| `mode`                      | `append` (varsayılan), `replace`, `upsert` (`key` alanıyla) |
| `maxRows`                   | Tutulan satır sınırı (varsayılan 1000)                      |
| `throttle`                  | Toplu güncelleme penceresi (ms, varsayılan 100)             |
| `mapping`                   | Mesaj içindeki satır yolu ve alan eşlemesi (REST ile aynı)  |
| `initial`                   | Bağlantıdan önce gösterilecek satırlar                      |
| `reconnect`                 | `false` ya da `{ attempts, delay, factor, maxDelay }`       |
| `eventField`, `eventFilter` | Mesajdaki olay adı alanı ve kabul edilen olaylar            |

```json live
{
  "type": "chart",
  "chart": "line",
  "title": "Canlı fiyat (sahte /ws/ticks)",
  "datasource": {
    "type": "websocket",
    "url": "/ws/ticks",
    "mode": "append",
    "maxRows": 60,
    "mapping": { "items": "ticks" }
  },
  "xField": "time",
  "yField": "price",
  "xAxisType": "time",
  "smooth": true,
  "animation": false,
  "height": 240
}
```

`live` olayı her toplu güncellemede `{ id, rows, added }` yayımlar; bağlantı koptuğunda `error` ve
yeniden bağlanmada `retry` olayları gelir.

## Periyodik yenileme

REST ve GraphQL kaynaklarında `refresh: <ms>` düzenli yeniden çekme yapar; dashboard düzeyinde
`refresh` tüm bileşenleri aynı anda yeniler. Önbellek (`cache`) ile birlikte kullanıldığında TTL
dolmadan istek atılmaz.

## Parametreler ve şablonlar

URL, `params`, `variables`, `headers` ve `body` içinde `{{ params.* }}`, `{{ filters.* }}` ve tarih
fonksiyonları kullanılabilir:

```json fragment
{
  "type": "rest",
  "url": "/api/sales",
  "params": {
    "from": "{{ formatDate(startOfMonth(today()), 'yyyy-MM-dd') }}",
    "region": "{{ filters.bolge }}"
  }
}
```

`handle.setFilters()` ile filtre değişince şablona bağlı kaynaklar yeniden çekilir.

## CSV

`responseType: "csv"` (ya da `text/csv` içerik türü) başlık satırlı CSV'yi satırlara çevirir;
ayırıcı (`;`, `,`, tab) otomatik algılanır, tırnaklı alanlar ve ondalık virgül desteklenir. Aynı
ayrıştırıcı `parseCsv` olarak Core'dan dışa aktarılır ve Designer'ın örnek veri yükleyicisinde
kullanılır.

## İptal ve temizlik

Her kaynak isteği bir `AbortSignal` alır; bileşen yok edildiğinde ya da yeni bir istek başladığında
önceki iptal edilir. Eş zamanlı aynı istekler paylaşılır: bir çağıran iptal etse diğerleri
etkilenmez.

## Güvenlik

- Yalnızca `http(s)` ve `ws(s)` şemaları; göreli yollar `baseUrl`'e çözülür.
- Kimlik bilgileri yalnızca `render` seçeneklerindeki sağlayıcılardan gelir. Spec içinde
  `token`/`key`/`password` reddedilir.
- Satırlar güvenilmez kabul edilir: metin olarak yazılır, HTML sütunları temizleyiciden geçer.
- Kütüphane tarayıcıda çalışır; SSRF korumaları sunucu proxy'sinin sorumluluğundadır.

## Şemalar

```cc-schema datasource:websocket
```
