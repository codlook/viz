# Veri Kaynakları

Codlook VIZ'de veri üç yoldan gelir: satır içi `data`, bir `datasource` nesnesi ya da `datasources`
haritasındaki adlandırılmış kaynak. Kaynaklar **adaptörlerdir**; `rest`, `graphql`, `websocket`,
`file` ve `odata` yerleşiktir, `registerDataSource` ile yenileri eklenir. Hangi kaynak olursa olsun
satırlar aynı veri hattından geçer.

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

## Dosya kaynağı (CSV, JSON, XLSX)

`file` kaynağı tablo verisini bir dosyadan okur. Dosya ya `url` ile çekilir (göreli ya da `http(s)`;
`data:` ve `blob:` adresleri reddedilir) ya da uygulamanın `render` sırasında verdiği bir
`File`/`Blob`'dur: `render(hedef, spec, { files: { yukleme: file } })` ve spec'te
`{ "type": "file", "name": "yukleme" }`. Bir `<input type="file">` ile seçilen Excel dosyasını
tabloya bağlamanın en kısa yolu budur.

```js
const input = document.querySelector("#dosya");
input.addEventListener("change", () => {
  render("#tablo", {
    type: "table",
    datasource: { type: "file", name: "yukleme", sheet: "Satış", infer: true },
  }, { files: { yukleme: input.files[0] } });
});
```

| Anahtar                                                   | Açıklama                                                                                                                         |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `url` / `name`                                            | Tam olarak biri: dosya adresi ya da `options.files` içindeki anahtar                                                             |
| `format`                                                  | `csv`, `json`, `xlsx` ya da `auto` (varsayılan): uzantı, içerik türü, sonra içerik (JSON ayrıştırılıyorsa JSON, değilse CSV)     |
| `sheet`, `range`                                          | XLSX: sayfa adı ya da 0 tabanlı sıra (varsayılan ilk sayfa); `"A1:F200"` gibi hücre aralığı                                      |
| `header`                                                  | İlk satır sütun adlarıdır (varsayılan `true`); `false` → `col1`, `col2`… Boş ya da yinelenen başlıklar da `colN` olur            |
| `skipRows`                                                | Başlıktan önce atlanacak satır sayısı (başlık metni, not satırları)                                                              |
| `path`                                                    | JSON: satır dizisinin noktalı yolu (`"data.rows"`); verilmezse dizi ya da ilk dizi alanı kullanılır; dizi-dizisi başlıkla okunur |
| `delimiter`                                               | CSV ayırıcı (`;`, `,`, sekme, boru); verilmezse ilk satırdan algılanır                                                           |
| `encoding`                                                | Metin kodlaması (`utf-8`, `windows-1254` …)                                                                                      |
| `infer`                                                   | `true` → sayı görünümlü metinler (`1.234,56` ve `1,234.56`), `true`/`false` ve `gg.AA.yyyy` tarihler dönüştürülür                |
| `mapping`                                                 | REST ile aynı alan eşleme / `transform`                                                                                          |
| `cache`, `auth`, `headers`, `timeout`, `retry`, `refresh` | `url` ile çekilen dosyalar için REST ile aynı                                                                                    |

CSV hücreleri metin olarak kalır (`infer` yoksa); sütun türleri ya da `computed` alanlar dönüştürür.
XLSX'te sayılar sayı kalır, tarihler ISO metne çevrilir (saat 00:00 ise yalnız tarih), formüller
hesaplanmış sonucunu, zengin metin düz metni verir. XLSX okuma tarayıcıda tembel yüklenen ExcelJS
ile yapılır; Deno/Node gibi DOM'suz ortamlarda `xlsx` açık bir hata verir.

```json
{
  "type": "table",
  "datasource": {
    "type": "file",
    "url": "/uploads/satislar.csv",
    "delimiter": ";",
    "infer": true
  },
  "columns": [
    { "field": "date", "header": "Tarih", "type": "date" },
    { "field": "region", "header": "Bölge" },
    { "field": "amount", "header": "Tutar", "type": "number", "format": "currency" }
  ]
}
```

```json fragment
{
  "type": "file",
  "url": "/exports/rapor.json",
  "path": "result.rows",
  "skipRows": 0,
  "mapping": { "fields": { "tarih": "date", "tutar": "amount" } }
}
```

## OData

`odata` kaynağı OData v4 (JSON) servislerine bağlanır: `$select`, `$expand`, `$filter`, `$orderby`,
`$top`, `$skip` ve `$count` spec'ten üretilir; `@odata.count` toplam satır, `@odata.nextLink`
sonraki sayfa olur. `pagination.mode: "server"` ile tablonun sütun filtreleri, arama kutusu,
sıralaması ve sayfası sunucuya gider: filtreler `contains(alan,'metin')`, arama `searchFields`
üzerinde `or`, sıralama `$orderby`, sayfa `$top`/`$skip`. Değerler her zaman kaçışlanır
(`'O''Reilly'`); `x' or 1 eq 1` gibi bir metin sorguyu bozamaz. Alan adları doğrulanır, `Musteri.Ad`
→ `Musteri/Ad` gezinme yoluna çevrilir.

| Anahtar                                           | Açıklama                                                                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `url`, `entity`                                   | Servis kökü (+ `entity`) ya da doğrudan varlık kümesi adresi                                                        |
| `select`, `expand`                                | `$select` (dizi ya da virgüllü metin) ve `$expand` (olduğu gibi geçer)                                              |
| `filter`                                          | Ham `$filter`; diğer filtrelerle `and` ile birleşir                                                                 |
| `filters`                                         | Veri hattındaki `filters` ile aynı yapı (`field/op/value`, `and`/`or`/`not`), OData'ya çevrilir                     |
| `orderby`, `top`, `skip`                          | Bileşen sıralama göndermediğinde `$orderby`; istemci modunda `$top`/`$skip`                                         |
| `count`                                           | `$count=true` (varsayılan); `false` ise toplam `nextLink` varlığından çıkarılır                                     |
| `searchFields`                                    | Sunucu modunda arama kutusunun `contains` ile tarayacağı alanlar (yoksa arama açık hata verir)                      |
| `pagination`                                      | `{ mode, pageSize, maxPages }`; `mode`: `client`, `all` ya da `server`; `all` `nextLink`'i `maxPages`'e kadar izler |
| `params`, `headers`, `auth`                       | Ek sorgu parametreleri, başlıklar ve kimlik sağlayıcısı (REST ile aynı; sır spec'e yazılmaz)                        |
| `cache`, `timeout`, `retry`, `refresh`, `mapping` | REST ile aynı                                                                                                       |

Desteklenen filtre işleçleri: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `nin`, `contains`,
`notContains`, `startsWith`, `endsWith`, `between`, `isNull`, `notNull`, `isEmpty`, `notEmpty`,
`isTrue`, `isFalse`. Sayılar ve mantıksal değerler tırnaksız, ISO 8601 tarih metinleri ve `Date`
değerleri tırnaksız (`Edm.Date`/`DateTimeOffset`), diğer metinler tırnaklı yazılır. `expr`
filtreleri OData'ya çevrilemez.

```json
{
  "type": "table",
  "datasource": {
    "type": "odata",
    "url": "https://ornek.test/odata/",
    "entity": "Orders",
    "select": ["Id", "Date", "Customer.Name", "Amount"],
    "filters": [{ "field": "Status", "op": "in", "value": ["open", "paid"] }],
    "searchFields": ["Customer.Name"],
    "pagination": { "mode": "server", "pageSize": 25 }
  },
  "columns": [
    { "field": "Date", "header": "Tarih", "type": "date" },
    { "field": "Customer/Name", "header": "Müşteri" },
    { "field": "Amount", "header": "Tutar", "type": "number", "format": "currency" }
  ],
  "pagination": true,
  "pageSize": 25
}
```

Yukarıdaki spec
`$select=Id,Date,Customer/Name,Amount&$filter=Status in ('open','paid')&$count=true&$top=25` üretir;
kullanıcı "Tutar"a göre sıralayıp "Müşteri" sütununu filtrelediğinde `$orderby=Amount desc` ve
`contains(Customer/Name,'...')` eklenir. `buildODataQuery(spec, query)` ve `odataFilter(filtre)` saf
yardımcılar olarak dışa aktarılır.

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

```cv-schema datasource:websocket
```

```cv-schema datasource:file
```

```cv-schema datasource:odata
```
