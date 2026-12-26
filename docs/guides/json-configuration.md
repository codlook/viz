# JSON Yapılandırması

Codlook VIZ'de her şey bir JSON tanımıdır. Bu sayfa tüm bileşenlerin paylaştığı **temel şemayı**,
veri hattı anahtarlarını, ifade şablonlarını ve doğrulama kurallarını anlatır. Bileşene özel
anahtarlar ilgili motor sayfalarında ve [API Referansı](#/api-reference)'nda listelenir.

## Temel şema

```cv-schema base
```

`type` zorunludur ve kayıtlı bir bileşen adı olmalıdır. `version` verilmezse güncel spec sürümü
varsayılır; eski sürümler `migrate()` ile otomatik yükseltilir.

## Veri

Üç kaynak vardır, öncelik sırasıyla:

1. `data` – satır dizisi.
2. `datasource` – tek kaynak nesnesi (`{ "type": "rest", ... }`) ya da `datasources` içindeki bir
   kaynağın adı.
3. `render(..., { data })` seçeneği.

```json fragment
{
  "datasources": {
    "satislar": { "type": "rest", "url": "/api/sales", "mapping": { "items": "data.items" } },
    "ozet": {
      "type": "graphql",
      "url": "/graphql",
      "query": "{ summary { region total } }",
      "mapping": { "items": "summary" }
    }
  },
  "datasource": "satislar"
}
```

Kapsayıcılar (`row`, `column`, `report`, `dashboard`) veriyi alt bileşenlerle paylaşır; alt bileşen
kendi `data`/`datasource`'unu verirse onu kullanır.

## Veri hattı anahtarları

| Anahtar      | Biçim                                                                                                    | Örnek                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `filters`    | `{ field, op, value }`, `{ and: [...] }`, `{ or: [...] }`, `{ not: {...} }`, `{ expr }` ya da dizi (AND) | `{ "field": "amount", "op": "gte", "value": 1000 }`    |
| `search`     | `string` ya da `{ query, fields }`                                                                       | `{ "query": "acme", "fields": ["customer"] }`          |
| `computed`   | `[{ field, expr }]`                                                                                      | `[{ "field": "net", "expr": "amount - discount" }]`    |
| `groupBy`    | alan adı, alan dizisi ya da `{ field, as }`                                                              | `["region", "month"]`                                  |
| `aggregates` | `[{ field, fn, as }]`                                                                                    | `[{ "field": "amount", "fn": "sum", "as": "amount" }]` |
| `totals`     | `boolean` – `totals.*` kapsamını hesapla                                                                 | `true`                                                 |
| `sort`       | `"field"`, `"-field"`, `"field:desc"`, `{ field, dir }` ya da dizi                                       | `["region", "-amount"]`                                |
| `page`       | `{ size, index }`                                                                                        | `{ "size": 50, "index": 0 }`                           |

```json live
{
  "type": "table",
  "data": [
    { "region": "Ege", "customer": "Acme", "amount": 1200, "discount": 100 },
    { "region": "Ege", "customer": "Beta", "amount": 800, "discount": 0 },
    { "region": "Marmara", "customer": "Gama", "amount": 2600, "discount": 300 },
    { "region": "Marmara", "customer": "Delta", "amount": 400, "discount": 50 }
  ],
  "filters": {
    "and": [{ "field": "amount", "op": "gt", "value": 500 }, { "expr": "discount < amount * 0.5" }]
  },
  "computed": [{ "field": "net", "expr": "amount - discount" }],
  "groupBy": "region",
  "aggregates": [
    { "field": "net", "fn": "sum", "as": "net" },
    { "field": "customer", "fn": "countDistinct", "as": "customers" }
  ],
  "sort": "-net",
  "columns": [
    { "field": "region", "header": "Bölge" },
    { "field": "customers", "header": "Müşteri", "type": "number" },
    { "field": "net", "header": "Net", "type": "number", "format": "currency" }
  ]
}
```

## Şablonlar ve ifadeler

Metin alanları `{{ ifade }}` şablonlarını destekler; `expr`, `validate`, `rowClass`, `visible` gibi
alanlar doğrudan ifade alır.

```json live
{
  "type": "text",
  "data": [{ "amount": 1250.5 }, { "amount": 980 }],
  "text": "{{ count }} kayıt · toplam {{ format(sum(rows, 'amount'), 'currency') }} · ortalama {{ format(avg(rows, 'amount'), { 'type': 'number', 'maximumFractionDigits': 1 }) }} · {{ formatDate(today(), 'dd.MM.yyyy') }}"
}
```

## Biçim tanımları

`format`, kısa ad (`"currency"`, `"percent"`, `"number"`, `"integer"`, `"date"`, `"datetime"`,
`"time"`, `"text"`, `"boolean"`, `"bytes"`) ya da nesne olabilir:

```json fragment
{
  "type": "currency",
  "currency": "TRY",
  "minimumFractionDigits": 2,
  "negative": "parentheses",
  "nullText": "–"
}
```

Sayısal alanlar: `precision`, `minimumFractionDigits`/`maximumFractionDigits`, `useGrouping`, `sign`
(`auto`/`always`/`never`), `negative` (`minus`/`parentheses`), `prefix`/`suffix` ve `notation`:
`"compact"` 2.500.000'i "2,5 Mn" (en-US: "2.5M") olarak kısaltır. Grafik değer eksenleri varsayılan
olarak compact gösterir; tooltip ve etiketler tam biçimi korur (`yAxis.format.notation: "standard"`
ile kapatılır). Tarihler için `{ "type": "date", "pattern": "dd.MM.yyyy" }` ya da
`dateStyle`/`timeStyle`. Yerel, `render` seçeneği `locale` ya da spec'teki `locale` ile belirlenir.

## Dil ve yerelleştirme

Site (belgeler, örnekler, benchmark sayfaları) ziyaretçinin tarayıcı dillerinden sitenin sunduğu
ilkini açar; hiçbiri yoksa İngilizce. Gezinme çubuğundaki dil menüsü seçimi değiştirir ve hatırlar;
`?lang=tr` gibi bir adres parametresi her ikisinin önüne geçer. Sunulan diller
`docs/assets/i18n.js` içindeki `LANGUAGES` listesidir: Türkçe kaynak dildir (metinler sayfaların
içinde durur), diğer her dil `docs/i18n/<kod>.json` sözlüğüyle gelir (Türkçe metin → çeviri). Yeni
bir dil eklemek için listeye bir satır ekleyin, `deno task i18n --write` ile boş sözlüğü oluşturup
doldurun; `deno task i18n` eksik ve kullanılmayan girdileri raporlar ve aynı denetim test olarak
koşar. Çevirisi olmayan bir metin İngilizceye, o da yoksa Türkçeye düşer.

Kütüphanede dil tek bir yerden gelir: `render` seçeneği `locale` (ya da spec'teki `locale`). Sayı ve
tarih biçimleri bu yerele göre üretilir; bileşen arayüzü metinleri (DataGrid'in "kayıt"/"Kolonlar"
gibi etiketleri, pano araç çubuğu, Designer panelleri, doğrulama mesajları) yerelin dil önekine göre
seçilir: `tr-*` Türkçe, `en-*` İngilizce, `addLanguage` ile eklenmiş başka bir dil varsa o; eşleşme
yoksa İngilizce. Varsayılan yerel `tr-TR`'dir.

```js
render(el, spec, { locale: "en-US" }); // İngilizce arayüz, en-US sayı ve tarih biçimi
```

Kütüphaneye yeni bir arayüz dili `addLanguage` ile eklenir. Her modülün sözlüğü ayrı verilir
(`core`, `charts`, `datagrid`, `dashboard`, `reports`, `maps`, `finance`, `designer`); anahtarlar
`src/<modül>/messages.js` dosyalarının `tr` bloğundadır, verilmeyen anahtarlar İngilizceye düşer.
Modüller tembel yüklendiği için çağrı uygulamanın başında yapılabilir; sözlük modül yüklenince
birleştirilir.

```js
import { addLanguage, render } from "codlook-viz";

addLanguage("de", {
  datagrid: { search: "Suchen", searchPlaceholder: "Suchen…", columns: "Spalten" },
  charts: { noData: "Keine Daten" },
});
render(el, spec, { locale: "de-DE" }); // Almanca arayüz, de-DE sayı ve tarih biçimi
```

Veri içeriği (kolon başlıkları, etiketler, başlıklar) spec'in bir parçasıdır ve çevrilmez; iki dilli
bir uygulama, dile göre farklı spec başlıkları geçirir.

## Görünürlük ve stil

`visible` bir boolean ya da ifade olabilir (`"visible": "count > 0"`). `class` kök öğeye sınıf
ekler; `style` nesnesi CSS özelliklerini satır içi uygular. `title`/`subtitle` tüm bileşenlerde
ortaktır.

## Tema

`theme` bir tema adı (`"light"`, `"dark"` ya da `registerTheme` ile eklenen) veya `extends` taşıyan
kısmi nesne olabilir:

```json fragment
{
  "theme": {
    "extends": "light",
    "colors": { "primary": "#0f766e" },
    "chart": { "palette": ["#0f766e", "#f59e0b"] }
  }
}
```

## Doğrulama ve güvenlik

- Tanım düz nesne olmalıdır; `__proto__`, `constructor`, `prototype` anahtarları her seviyede
  reddedilir (`UNSAFE_KEY`).
- Temel şema ve bileşen şeması JSON Schema alt kümesiyle doğrulanır: `type`, `enum`, `const`,
  `required`, `minimum`, `minLength`, `items`, `properties`, `anyOf`. Hatalar `$.yol` ile
  raporlanır.
- Bilinmeyen anahtarlar şema tarafından reddedilmez (ileriye dönük uyumluluk için); yazım hatalarını
  yakalamak isterseniz `validate` sonrası anahtarları şemanın `properties` listesiyle karşılaştırın.
  Bu portalın içerik testi tam olarak bunu yapar.
- Varsayılanlar şemadan uygulanır; dışa aktarılan JSON'da yalnızca sizin yazdığınız anahtarlar
  kalır.

```js
import { BASE_SCHEMA, prepareSpecSync, validate } from "./src/index.js";
const problems = validate(BASE_SCHEMA, spec); // [{ path: "$.sort", message: "..." }]
const prepared = prepareSpecSync(spec); // fırlatır: SCHEMA_INVALID / UNSAFE_KEY
```

## Sürüm

`version` alanı spec sürümüdür (şu an `1`). Yeni bir sürüm çıktığında `registerMigration(from, fn)`
ile kayıtlı geçişler zincirleme uygulanır; eski tanımlar çalışmaya devam eder. Ayrıntı:
[Geçiş Rehberi](#/migration-guide).
