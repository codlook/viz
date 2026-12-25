# DataGrid

`table` bileşeni bağımlılık içermeyen bir veri tablosudur: sanal kaydırma, çok sütunlu sıralama,
sütun filtreleri, arama, gruplama ve ara toplamlar, sabit sütunlar, satır içi düzenleme, seçim, pano
kopyala/yapıştır, master-detail satırlar, koşullu stiller ve CSV/TSV/JSON dışa aktarma.

## Temel kullanım

```json live
{
  "type": "table",
  "title": "Cari hareketler",
  "data": [
    {
      "tarih": "2026-03-01",
      "cari": "Acme Ltd.",
      "borc": 12500,
      "alacak": 0,
      "vade": "2026-04-01"
    },
    { "tarih": "2026-03-03", "cari": "Beta A.Ş.", "borc": 0, "alacak": 4000, "vade": "2026-03-20" },
    { "tarih": "2026-03-05", "cari": "Acme Ltd.", "borc": 0, "alacak": 7500, "vade": "2026-03-30" },
    { "tarih": "2026-03-09", "cari": "Gama San.", "borc": 9800, "alacak": 0, "vade": "2026-05-09" }
  ],
  "columns": [
    { "field": "tarih", "header": "Tarih", "type": "date", "width": 110 },
    { "field": "cari", "header": "Cari", "pinned": "left" },
    {
      "field": "borc",
      "header": "Borç",
      "type": "number",
      "format": "currency",
      "aggregate": "sum",
      "blankZero": true
    },
    {
      "field": "alacak",
      "header": "Alacak",
      "type": "number",
      "format": "currency",
      "aggregate": "sum",
      "blankZero": true
    },
    {
      "field": "bakiye",
      "header": "Bakiye",
      "type": "number",
      "format": "currency",
      "expr": "borc - alacak",
      "colorBySign": true
    },
    { "field": "vade", "header": "Vade", "type": "date" }
  ],
  "searchable": true,
  "showTotals": true,
  "striped": true,
  "rowNumbers": true
}
```

## Sütunlar

| Anahtar                                                  | Açıklama                                                                                    |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `field`, `header`                                        | Veri alanı ve başlık; `columns` yoksa `autoColumns` ile veriden türetilir                   |
| `type`                                                   | `string`, `number`, `date`, `boolean`; sıralama, filtre ve hizalamayı belirler              |
| `format`                                                 | Biçim adı ya da nesnesi                                                                     |
| `width`, `minWidth`, `maxWidth`, `align`, `wrap`         | Ölçü ve hizalama; `resizable` ile kullanıcı sürükleyerek değiştirir                         |
| `sortable`, `filterable`, `hidden`, `hideable`, `pinned` | Davranış; `pinned`: `"left"`/`"right"`                                                      |
| `expr`, `template`                                       | Hesaplanan hücre değeri / `{{ }}` metni                                                     |
| `aggregate`, `aggregateFormat`                           | Alt bilgi ve ara toplam toplayıcısı                                                         |
| `colorBySign`, `blankZero`                               | Finansal sütunlar için işaret rengi ve sıfır gizleme                                        |
| `styles`                                                 | `[{ when, class, color, background, bold, italic }]` koşullu hücre stilleri                 |
| `editable`, `editor`, `options`, `validate`              | Düzenleme: `text`, `number`, `select`, `date`, `checkbox`; `validate` ifadesi `value` görür |

`columnDefaults` tüm sütunlara uygulanacak ortak ayarları taşır.

## Gruplama ve ara toplamlar

```json live
{
  "type": "table",
  "data": [
    { "bolge": "Ege", "sehir": "İzmir", "tutar": 400 },
    { "bolge": "Ege", "sehir": "Aydın", "tutar": 150 },
    { "bolge": "Marmara", "sehir": "İstanbul", "tutar": 900 },
    { "bolge": "Marmara", "sehir": "Bursa", "tutar": 300 },
    { "bolge": "Akdeniz", "sehir": "Antalya", "tutar": 250 }
  ],
  "groupBy": "bolge",
  "columns": [
    { "field": "bolge", "header": "Bölge" },
    { "field": "sehir", "header": "Şehir" },
    {
      "field": "tutar",
      "header": "Tutar",
      "type": "number",
      "format": "currency",
      "aggregate": "sum"
    }
  ],
  "subtotals": true,
  "showTotals": true,
  "groupCount": true,
  "groupsCollapsed": false
}
```

Tablodaki `groupBy`, satırları açılır-kapanır gruplar hâlinde gösterir (veriyi özetlemez);
`aggregates` ile birlikte kullanıldığında ise önce özetleme yapılır. Birden çok seviye için dizi
verin.

## Pivot tablo

`pivot` bileşeni, uzun satırları satır boyutu × sütun boyutu × ölçü matrisine çevirir ve sonucu
DataGrid ile çizer: sanal kaydırma, sıralama, arama, sütun menüsü, CSV ve rapor dışa aktarımı aynen
çalışır.

```json live
{
  "type": "pivot",
  "data": [
    { "bolge": "Ege", "urun": "A", "ay": "2026-01-10", "tutar": 100 },
    { "bolge": "Ege", "urun": "B", "ay": "2026-01-20", "tutar": 50 },
    { "bolge": "Ege", "urun": "A", "ay": "2026-02-05", "tutar": 70 },
    { "bolge": "Marmara", "urun": "A", "ay": "2026-01-15", "tutar": 300 },
    { "bolge": "Marmara", "urun": "B", "ay": "2026-03-01", "tutar": 20 },
    { "bolge": "Akdeniz", "urun": "B", "ay": "2026-02-11", "tutar": 90 }
  ],
  "rows": { "field": "bolge", "label": "Bölge" },
  "columns": { "field": "ay", "dateUnit": "month" },
  "values": [{ "field": "tutar", "fn": "sum", "header": "Tutar" }],
  "format": "currency",
  "compact": true,
  "toolbar": false
}
```

| Anahtar                          | Açıklama                                                                                             |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `rows`                           | Satır boyutları: alan adı ya da `{ field, label, sort, dateUnit }`; dizi verilirse iç içe seviyeler  |
| `columns`                        | Sütun boyutları; her farklı değer bir sütun grubu olur (`dateUnit` ile ay/çeyrek/yıl)                |
| `values`                         | Ölçüler: `{ field, fn, header, format, expr }`; `fn` kayıtlı herhangi bir toplayıcı                  |
| `rowTotals`, `columnTotals`      | Ölçü başına toplam sütunu ve genel toplam satırı; toplamsal olmayan ölçüler (avg) dipnotta boş kalır |
| `columnSort`, `maxColumns`       | Sütun anahtarı sırası ve güvenlik sınırı (varsayılan 100)                                            |
| `filters`, `computed`            | Pivottan **önce** ham satırlara uygulanır; tablo arama/sıralama matris üzerinde çalışır              |
| `format`, `blankZero`, `pinRows` | Ölçü sütunlarının biçimi, sıfırları boş gösterme, boyut sütunlarını sola sabitleme                   |

Finans modülü yüklüyse `sum`/`avg` Decimal ile hesaplanır; dashboard filtreleri ve adlandırılmış
veri kaynakları tabloyla aynı biçimde çalışır. Saf işlem `pivot(rows, spec)` olarak dışa aktarılır.

## Düzenleme, seçim ve pano

```json live
{
  "type": "table",
  "data": [
    { "urun": "Kalem", "adet": 10, "birim": 4.5, "durum": "aktif" },
    { "urun": "Defter", "adet": 3, "birim": 22, "durum": "pasif" }
  ],
  "editable": true,
  "selection": "multiple",
  "checkbox": true,
  "paste": true,
  "columns": [
    { "field": "urun", "header": "Ürün", "editable": true },
    {
      "field": "adet",
      "header": "Adet",
      "type": "number",
      "editor": "number",
      "editable": true,
      "validate": "value >= 0"
    },
    {
      "field": "birim",
      "header": "Birim",
      "type": "number",
      "format": "currency",
      "editable": true
    },
    {
      "field": "durum",
      "header": "Durum",
      "editor": "select",
      "options": ["aktif", "pasif"],
      "editable": true
    },
    {
      "field": "toplam",
      "header": "Toplam",
      "type": "number",
      "format": "currency",
      "expr": "adet * birim"
    }
  ]
}
```

Hücreye çift tıklayın ya da Enter'a basın; `edit` olayı `{ row, field, value, previous }` taşır,
`validate` başarısız olursa `editInvalid` yayımlanır ve değer geri alınır. `copy` seçili satırları
TSV olarak panoya yazar; `paste` panodaki satırları düzenlenebilir hücrelere dağıtır.

## Koşullu satır stilleri ve master-detail

```json live
{
  "type": "table",
  "data": [
    {
      "cari": "Acme",
      "bakiye": -1200,
      "vadeGecikme": 35,
      "hareketler": [{ "t": "2026-01-10", "tutar": -1200 }]
    },
    {
      "cari": "Beta",
      "bakiye": 300,
      "vadeGecikme": 0,
      "hareketler": [{ "t": "2026-02-01", "tutar": 300 }]
    }
  ],
  "columns": [
    { "field": "cari", "header": "Cari" },
    {
      "field": "bakiye",
      "header": "Bakiye",
      "type": "number",
      "format": "currency",
      "colorBySign": true
    },
    { "field": "vadeGecikme", "header": "Gecikme (gün)", "type": "number" }
  ],
  "rowStyles": [{ "when": "vadeGecikme > 30", "background": "#fee2e2", "bold": true }],
  "detail": {
    "type": "text",
    "text": "{{ cari }} için {{ len(hareketler) }} hareket; ilk tarih {{ hareketler[0].t }}"
  },
  "detailHeight": 60
}
```

Satırın başındaki ok `detail` bileşenini açar; `detail` herhangi bir bileşen tanımı olabilir (iç içe
tablo, grafik) ve satır alanları şablon kapsamındadır.

## Sanal kaydırma ve sayfalama

- `virtual: true` (varsayılan, `height` verildiğinde) yalnızca görünür satırları DOM'a yazar;
  `overscan` tampon satır sayısıdır. 100.000 satır sorunsuzdur.
- `pagination: true` + `pageSize`, `pageSizes` istemci tarafı sayfalama ekler.
- Sunucu tarafı sayfalama/sıralama/filtre için veri kaynağında `pagination.mode: "server"` kullanın;
  tablo `page`, `sort`, `filter`, `search` olaylarını kaynağa iletir ve araç çubuğunda `meta.total`
  gösterir. Ayrıntı: [REST API](#/rest-api).

## Araç çubuğu, sütun menüsü, arama

`toolbar` (arama kutusu, kayıt sayısı, dışa aktarma, sütun seçici), `columnMenu`
(gizle/sabitle/filtrele), `searchable`, `filterable`, `multiSort` (Shift + tıklama), `columnMenu`
ile sütun görünürlüğü kullanıcı tarafından değiştirilebilir; `columns` olayı yeni düzeni verir.

## Olaylar

`rowClick`, `cellClick`, `select`, `sort`, `filter`, `search`, `page`, `edit`, `editInvalid`,
`copy`, `paste`, `columns`, `columnResize`, `groupToggle`, `expand`.

```js
handle.on("select", (e) => console.log(e.rows));
handle.on("edit", (e) => saveToServer(e.row, e.field, e.value));
```

## Dışa aktarma

`handle.export("csv" | "tsv" | "json" | "rows")`. CSV ayırıcısı `csvSeparator` (varsayılan `;`,
Excel/Türkçe uyumlu) ve UTF-8 BOM ile yazılır. Excel ve PDF çıktısı için tabloyu bir
[rapora](#/report-engine) koyun.

## Performans

Ölçümler [Performans](#/performance) sayfasında (10.000 satır ilk çizim 19 ms, sanal pencere 117 ms,
2 seviyeli gruplama 343 ms – Chromium, `benchmarks/datagrid.html`).

## Şema

```lc-schema table
```
