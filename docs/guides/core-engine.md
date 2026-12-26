# Core Engine

Core (`src/core/`), tüm bileşenlerin üzerine kurulduğu çekirdektir: `render()`, şema doğrulama, veri
hattı, ifade motoru, tema motoru, registry, güvenlik yardımcıları ve beş yerleşik bileşen (`stat`,
`text`, `html`, `row`, `column`). Hiçbir üçüncü parti bağımlılığı yoktur.

## render()

```js
import { render } from "./src/index.js";
const handle = render(target, spec, options);
```

| Parametre | Açıklama                                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `target`  | CSS seçici ya da `HTMLElement`. Bulunamazsa `TARGET_NOT_FOUND` fırlatılır.                                                       |
| `spec`    | JSON tanımı. `prepareSpecSync` ile prototip kirliliği denetimi, sürüm geçişi, temel şema doğrulaması ve varsayılanlar uygulanır. |
| `options` | Aşağıdaki tablo.                                                                                                                 |

### Render seçenekleri

| Seçenek   | Tür                                            | Açıklama                                                                                            |
| --------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `theme`   | `string \| ThemeSpec`                          | Tema adı ya da nesnesi; spec'teki `theme` önceliklidir.                                             |
| `locale`  | `string`                                       | Biçimlendirme yereli (varsayılan `tr-TR`).                                                          |
| `data`    | `object[]`                                     | Spec'te `data` yoksa kullanılacak satırlar.                                                         |
| `filters` | `object`                                       | Dışarıdan verilen filtre değerleri; ifadelerde `filters.*` olarak görünür.                          |
| `params`  | `object`                                       | Veri kaynağı URL/değişken şablonlarında `params.*`.                                                 |
| `auth`    | `AuthProvider \| Record<string, AuthProvider>` | Kimlik sağlayıcıları. **Asla JSON'a yazılmaz.**                                                     |
| `fetch`   | `typeof fetch`                                 | Test ve proxy senaryoları için özel `fetch`.                                                        |
| `baseUrl` | `string`                                       | Göreli veri kaynağı URL'lerinin kökü.                                                               |
| `onError` | `(err: CodlookChartError) => void`                | Her hata buraya düşer; verilmezse konsola yazılır.                                                  |
| `strict`  | `boolean`                                      | Bileşen çalışma zamanı hatalarını yerinde göstermekle kalmayıp yeniden fırlat (testler ve CI için). |

### Handle

| Üye                    | Açıklama                                                            |
| ---------------------- | ------------------------------------------------------------------- |
| `ready`                | Kök bileşen (ve ilk veri yüklemesi) tamamlanınca çözülen `Promise`. |
| `on(event, fn)`        | Olay aboneliği; abonelikten çıkma fonksiyonu döndürür.              |
| `update(patch)`        | Tanımı kısmen değiştirir; `theme` değişirse tema yeniden uygulanır. |
| `setData(rows)`        | Veriyi değiştirir, hattı yeniden çalıştırır.                        |
| `setFilters(patch)`    | Harici filtreleri birleştirir; bağlı bileşenler yeniden hesaplanır. |
| `export(format, opts)` | Bileşenin desteklediği biçimde `Blob` ya da `string` döndürür.      |
| `destroy()`            | DOM'u, gözlemcileri, zamanlayıcıları ve açık istekleri temizler.    |
| `instance`             | Bileşen örneği (ileri kullanım).                                    |
| `ctx`                  | `RenderContext`: `events`, `theme`, `filters`, `params`, `options`. |

## Yerleşik bileşenler

```cc-components
```

### stat

```json live
{
  "type": "stat",
  "label": "Açık bakiye",
  "data": [{ "debit": 1200.5 }, { "debit": 300 }, { "debit": -150.25 }],
  "field": "debit",
  "fn": "sum",
  "format": "currency",
  "colorBySign": true,
  "compare": { "value": 1000, "label": "geçen ay" }
}
```

`field` + `fn` (herhangi bir toplayıcı), `expr` (ifade; `rows` ve `totals` kapsamda) ya da `value`
(sabit) kullanılabilir. `compare` fark ve yüzdeyi gösterir.

### text ve html

`text`, `{{ }}` şablonlarını destekler ve her zaman `textContent` ile yazar. `html`, beyaz liste
temizleyicisinden geçen zengin metin içindir: yalnızca izin verilen etiketler ve
`http(s)`/`mailto`/göreli URL'ler kalır; `script`, `on*` öznitelikleri ve `javascript:` bağlantıları
atılır.

```json live
{
  "type": "column",
  "data": [{ "customer": "Acme", "amount": 5400 }, { "customer": "Beta", "amount": 2100 }],
  "components": [
    {
      "type": "text",
      "as": "h3",
      "text": "{{ count }} müşteri, toplam {{ format(sum(rows, 'amount'), 'currency') }}"
    },
    {
      "type": "html",
      "html": "<p>Temizlenmiş <strong>HTML</strong>: <a href='https://example.com'>bağlantı</a> kalır, <script>alert(1)</script> atılır.</p>"
    }
  ]
}
```

### row ve column

`components` dizisini yatay (`row`) veya dikey (`column`) dizer; `gap`, `minColumnWidth` ve
`inheritData` seçenekleri vardır. Alt bileşenler kendi `data`/`datasource`'larını vermedikçe
kapsayıcının verisini kullanır.

## Veri hattı

`runPipeline(rows, spec, ctx)` her bileşen için aynı sırayla çalışır:

1. **filters** – yapısal filtre nesneleri (`{ field, op, value }`, `and`/`or`/`not` grupları,
   `{ expr }`), dış `filters` ve dashboard filtreleri.
2. **search** – metin araması (tüm alanlar ya da verilen alanlar).
3. **computed** – `[{ field, expr }]` ile türetilmiş alanlar; `Decimal` değerleri korunur.
4. **groupBy** + **aggregates** – `sum`, `avg`, `min`, `max`, `count`, `countDistinct`, `first`,
   `last`, `median`, `list` ve finans modülüyle gelen `weightedAvg`, `balance`; `registerAggregator`
   ile yenileri eklenir.
5. **sort** – `"-field"`, `"field:desc"`, `{ field, dir }` ya da dizi; Türkçe yerel karşılaştırma.
6. **page** – `{ size, index }`.

Filtre operatörleri: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `nin`, `contains`, `notContains`,
`startsWith`, `endsWith`, `between`, `isNull`, `notNull`, `isEmpty`, `notEmpty`, `isTrue`,
`isFalse`.

## İfade motoru

`{{ }}` şablonları ve `expr` alanları kendi ayrıştırıcımızla çalışır; `eval` ya da `Function`
kullanılmaz, prototip zincirine erişim yoktur, yalnızca beyaz listedeki fonksiyonlar çağrılabilir.

| Grup                                  | Fonksiyonlar                                                                                                                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mantık                                | `if`, `coalesce`, `isNull`, `isEmpty`, `defaultTo`                                                                                                                                     |
| Sayı                                  | `abs`, `round`, `floor`, `ceil`, `min`, `max`, `pct`, `number`                                                                                                                         |
| Toplama (`rows` üzerinde)             | `sum`, `avg`, `count`, `countDistinct`, `first`, `last`, `minOf`, `maxOf`, `pluck`, `filterBy`                                                                                         |
| Metin                                 | `upper`, `lower`, `trim`, `len`, `concat`, `join`, `contains`, `startsWith`, `endsWith`, `replace`, `substring`, `padStart`, `split`, `string`                                         |
| Biçim                                 | `format(value, spec)`, `formatDate(value, pattern)`                                                                                                                                    |
| Tarih                                 | `now`, `today`, `date`, `year`, `month`, `day`, `weekday`, `daysBetween`, `addDays`, `startOfMonth`, `endOfMonth`                                                                      |
| Koleksiyon                            | `in`, `at`, `keys`, `boolean`                                                                                                                                                          |
| Finans (finance modülü yüklendiğinde) | `money`, `addMoney`, `subMoney`, `mulMoney`, `divMoney`, `pctOf`, `pctChange`, `percentAmount`, `vatAmount`, `grossOf`, `netOf`, `vatIncluded`, `discounted`, `withheldVat`, `convert` |

Kapsamdaki adlar: satır alanları, `row`, `rows`, `totals`, `count`, `filters`, `params`, `theme`.

```js
import { compile, evaluate } from "./src/index.js";
evaluate("sum(rows, 'amount') * 1.2", { rows });
const fn = compile("amount > 1000 && region == 'Ege'");
fn({ amount: 1200, region: "Ege" }); // true
```

## Registry

```js
import { listComponents, registerComponent, registerLazyComponent } from "./src/index.js";

registerComponent("badge", {
  schema: { type: "object", properties: { type: { const: "badge" }, text: { type: "string" } } },
  create: (ctx, spec) => new BadgeComponent(ctx, spec),
  needsData: false,
  description: "Küçük rozet",
});
registerLazyComponent("gantt", () => import("./my-gantt/index.js"));
```

Bir tanım (definition) `schema`, `create`, isteğe bağlı `container`, `needsData` ve `description`
taşır. Tembel kayıt, ilk kullanımda modülü yükler. Veri kaynakları için `registerDataSource` /
`registerLazyDataSource` aynı deseni izler.

## Hatalar

Tüm hatalar `CodlookChartError` örneğidir: `code` (`ErrorCodes`), `message`, `details` (`path` gibi).
Kodlar: `SCHEMA_INVALID`, `UNSAFE_KEY`, `UNKNOWN_COMPONENT`, `UNKNOWN_DATASOURCE`,
`UNKNOWN_AGGREGATOR`, `UNKNOWN_FUNCTION`, `EXPRESSION_SYNTAX`, `EXPRESSION_RUNTIME`,
`TARGET_NOT_FOUND`, `UNSAFE_URL`, `DATASOURCE_FAILED`, `UNSUPPORTED_VERSION`, `COMPONENT_FAILED`,
`EXPORT_FAILED`, `INVALID_AMOUNT`. Bileşen içi hatalar bileşenin yerinde `.cc-error` kutusuyla
gösterilir ve `onError`'a iletilir; hiçbir hata sessizce yutulmaz.

## DOM yardımcıları

`el(tag, { class, text, attrs, style, children })`, `clear(node)`,
`download(content, filename, mime)`, `ensureStyles(id, css)`, `observeResize(el, fn)`,
`resolveElement(target)`. Bileşen yazarken `innerHTML` yerine bunları kullanın.

Ayrıntılı özellik listesi: [API Referansı](#/api-reference).
