# GraphQL

`graphql` veri kaynağı bir GraphQL uç noktasına sorgu ya da mutasyon gönderir. REST adaptörüyle aynı
HTTP katmanını (kimlik sağlayıcıları, zaman aşımı, yeniden deneme, önbellek, eşleme) paylaşır; ek
olarak Relay bağlantılarını (`edges`/`node`/`pageInfo`) ve değişken tabanlı sayfalamayı anlar.

```json live
{
  "type": "chart",
  "chart": "bar",
  "title": "Bölge özeti (GraphQL)",
  "datasource": {
    "type": "graphql",
    "url": "/graphql",
    "query": "query Regions($year: Int) { regions(year: $year) { region total count } }",
    "variables": { "year": 2026 },
    "mapping": { "items": "regions" }
  },
  "xField": "region",
  "yField": "total",
  "format": "currency",
  "animation": false
}
```

## Seçenekler

| Anahtar                                                         | Açıklama                                                                                                                                |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `url`, `query`, `variables`, `operationName`                    | Sorgu belgesi ve değişkenler; `variables` içinde `{{ params.x }}` ve `{{ filters.x }}` şablonları çözülür                               |
| `headers`, `auth`, `credentials`, `timeout`, `cache`, `refresh` | REST ile aynı                                                                                                                           |
| `retry`                                                         | Varsayılan olarak yalnızca **sorgular** yeniden denenir (POST olsa da); mutasyonlar denenmez. `retry.always: true` ile zorlanabilir     |
| `mapping.items`                                                 | Satır dizisinin `data` altındaki yolu (`"regions"`, `"company.invoices[].lines"`)                                                       |
| `connection`                                                    | Relay bağlantısının yolu; `edges[].node` satır olur, `pageInfo.endCursor`/`hasNextPage` sayfalamayı besler                              |
| `pagination`                                                    | `type: "cursor"` için `first`/`after` değişkenleri (varsayılan adlar), `page`/`offset` türleri için `page`/`pageSize`, `offset`/`first` |
| `allowPartial`                                                  | `errors` dizisi doluyken `data` kabul edilsin mi (varsayılan: hata)                                                                     |

## Relay bağlantısı ve imleç sayfalama

```json fragment
{
  "type": "graphql",
  "url": "/graphql",
  "query": "query($first: Int, $after: String) { sales(first: $first, after: $after) { edges { node { date customer { name } amount } } pageInfo { endCursor hasNextPage } } }",
  "connection": "sales",
  "pagination": { "mode": "all", "type": "cursor", "pageSize": 100 }
}
```

`mode: "all"` tüm sayfaları birleştirir; `mode: "server"` tablonun istediği sayfayı `after`
imleciyle getirir.

## Mutasyon

Sorgu belgesi `mutation` ile başlıyorsa adaptör bunu tek seferlik işlem olarak çalıştırır (önbellek
yok, yeniden deneme yok). Dönen nesne `mapping.items` ile satıra dönüştürülür; bir `stat` içinde
sonucu göstermek için kullanışlıdır.

```json fragment
{
  "type": "graphql",
  "url": "/graphql",
  "query": "mutation($id: ID!) { approveInvoice(id: $id) { id status } }",
  "variables": { "id": "{{ params.invoiceId }}" },
  "mapping": { "items": "approveInvoice" }
}
```

## Hatalar

GraphQL `errors` dizisi `DATASOURCE_FAILED` olarak raporlanır; ilk hatanın mesajı ve `path`'i
`details` içinde taşınır. HTTP hataları ve zaman aşımı REST ile aynıdır.

## Şema

```cv-schema datasource:graphql
```
