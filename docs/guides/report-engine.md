# Report Engine

`report` bileşeni, alt bileşenleri basılabilir bir belgeye yerleştirir: firma başlığı, dönem ve
filtre özeti, bölüm başlıkları, sayfa sonları, yürüyen sayfa başlığı/altbilgisi, filigran; PDF
(pdfmake), Excel (ExcelJS), HTML ve CSV dışa aktarma. Ekranda A4/A5/Letter önizlemesi, yazdırmada
gerçek sayfa düzeni.

## Örnek

```json live stack
{
  "type": "report",
  "title": "Cari Hesap Ekstresi",
  "subtitle": "Acme Ltd.",
  "company": {
    "name": "Örnek Yazılım A.Ş.",
    "address": "Ankara",
    "taxOffice": "Çankaya",
    "taxId": "1234567890"
  },
  "period": { "from": "2026-01-01", "to": "2026-03-31" },
  "currency": "TRY",
  "page": { "size": "A4", "orientation": "portrait", "margins": 36 },
  "header": { "right": "{{ title }}" },
  "footer": { "left": "{{ date }}", "right": "Sayfa {{ page }} / {{ pages }}" },
  "data": [
    { "tarih": "2026-01-05", "aciklama": "Fatura 2026/15", "borc": 12500, "alacak": 0 },
    { "tarih": "2026-01-20", "aciklama": "Havale", "borc": 0, "alacak": 5000 },
    { "tarih": "2026-02-10", "aciklama": "Fatura 2026/41", "borc": 8400, "alacak": 0 },
    { "tarih": "2026-03-02", "aciklama": "Çek tahsilatı", "borc": 0, "alacak": 10000 }
  ],
  "components": [
    {
      "type": "row",
      "components": [
        {
          "type": "stat",
          "label": "Toplam borç",
          "field": "borc",
          "fn": "sum",
          "format": "currency"
        },
        {
          "type": "stat",
          "label": "Toplam alacak",
          "field": "alacak",
          "fn": "sum",
          "format": "currency"
        },
        {
          "type": "stat",
          "label": "Bakiye",
          "expr": "sum(rows, 'borc') - sum(rows, 'alacak')",
          "format": "currency",
          "colorBySign": true
        }
      ]
    },
    {
      "type": "chart",
      "chart": "bar",
      "sectionTitle": "Aylık hareket",
      "xField": "tarih",
      "yFields": ["borc", "alacak"],
      "height": 200,
      "animation": false
    },
    {
      "type": "table",
      "sectionTitle": "Hareketler",
      "pageBreak": "before",
      "columns": [
        { "field": "tarih", "header": "Tarih", "type": "date" },
        { "field": "aciklama", "header": "Açıklama" },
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
        }
      ]
    },
    {
      "type": "text",
      "text": "Bu ekstre {{ formatDate(today(), 'dd.MM.yyyy') }} tarihinde {{ count }} hareket üzerinden üretilmiştir.",
      "as": "small"
    }
  ]
}
```

Araç çubuğundaki düğmeler PDF, Excel, HTML ve yazdırma çıktısı üretir; `showToolbar: false` ile
gizlenir, `fileName` dosya adını belirler.

## Yapı

| Anahtar                     | Açıklama                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `title`, `subtitle`, `logo` | Rapor başlığı; `logo` güvenli bir resim URL'si                                                                                                         |
| `company`                   | `name`, `address`, `taxOffice`, `taxId`, `phone`, `email`, `web`                                                                                       |
| `date`, `period`            | Belge tarihi; `period: { from, to, label }`                                                                                                            |
| `currency`                  | Başlıkta gösterilen para birimi                                                                                                                        |
| `filtersSummary`            | Etkin filtreleri başlıkta özetle: `true` (otomatik), metin ya da `false`                                                                               |
| `meta`                      | Başlık altında anahtar/değer satırları (`[{ label, value }]`)                                                                                          |
| `header`, `footer`          | Yürüyen üst/alt bilgi `{ left, center, right }`; şablonlar `page`, `pages`, `date`, `title` görür                                                      |
| `watermark`                 | Sayfa arkasına çapraz metin (ör. "TASLAK")                                                                                                             |
| `page`                      | `size` (`A4`, `A5`, `A3`, `Letter`, `Legal`), `orientation`, `margins` (sayı ya da `{ top, right, bottom, left }`), `preview` (ekranda kâğıt görünümü) |
| `components`                | Sıralı bölümler; her biri bir bileşen tanımıdır                                                                                                        |
| `bands`                     | Bantlı düzen (aşağıda); verildiğinde bölümler bant sayfalarından sonra akar                                                                            |
| `parameters`, `params`      | Rapor parametreleri (form) ve başlangıç değerleri; `showParameters`, `autoApply`, `parametersSummary`                                                  |
| `embedded`                  | Alt rapor olarak gömülü: araç çubuğu yok, parametreler yerel kalır                                                                                     |
| `fontFamily`, `fontSize`    | Baskı tipografisi                                                                                                                                      |

### Bölüm anahtarları

Her alt bileşen iki ek anahtar alır: `sectionTitle` (bölüm başlığı) ve `pageBreak` (`"before"`,
`"after"`, `"avoid"`). Alt bileşenler raporun verisini paylaşır; kendi `data`/`datasource`'ları
olabilir.

## Bantlı düzen

Klasik rapor tasarımcılarındaki (DevExpress, Crystal, Jasper) **bant** modeli: her bant kâğıt
üzerinde bir şerittir, öğeleri milimetre cinsinden mutlak konumludur ve motor satırları bantlara
dağıtıp sayfalar. Bantlar: `reportHeader`, `pageHeader`, `groups[].header`, `detail`,
`groups[].footer`, `pageFooter`, `reportFooter`.

```json
{
  "type": "report",
  "title": "Satış listesi",
  "page": { "size": "A4", "margins": 15 },
  "aggregates": [{ "field": "amount", "fn": "sum" }],
  "bands": {
    "reportHeader": {
      "height": 18,
      "items": [
        {
          "kind": "label",
          "x": 0,
          "y": 0,
          "w": 120,
          "h": 9,
          "text": "{{ title }}",
          "style": { "fontSize": 16, "bold": true }
        }
      ]
    },
    "pageHeader": {
      "height": 8,
      "background": "#f1f5f9",
      "items": [
        { "kind": "label", "x": 0, "y": 1, "w": 40, "h": 6, "text": "Belge" },
        {
          "kind": "label",
          "x": 40,
          "y": 1,
          "w": 40,
          "h": 6,
          "text": "Tutar",
          "style": { "align": "right" }
        },
        {
          "kind": "label",
          "x": 130,
          "y": 1,
          "w": 50,
          "h": 6,
          "text": "Sayfa {{ page }} / {{ pages }}",
          "style": { "align": "right" }
        }
      ]
    },
    "groups": [{
      "field": "customer",
      "repeatHeader": true,
      "header": {
        "height": 7,
        "items": [
          {
            "kind": "field",
            "x": 0,
            "y": 0,
            "w": 100,
            "h": 6,
            "field": "group.keyText",
            "style": { "bold": true }
          }
        ]
      },
      "footer": {
        "height": 7,
        "items": [
          {
            "kind": "field",
            "x": 40,
            "y": 0,
            "w": 40,
            "h": 6,
            "expr": "sum(group.rows, 'amount')",
            "format": "currency"
          }
        ]
      }
    }],
    "detail": {
      "height": 6,
      "items": [
        { "kind": "field", "x": 0, "y": 0, "w": 40, "h": 6, "field": "doc" },
        {
          "kind": "field",
          "x": 40,
          "y": 0,
          "w": 40,
          "h": 6,
          "field": "amount",
          "format": "currency"
        }
      ]
    },
    "pageFooter": {
      "height": 8,
      "items": [{ "kind": "label", "x": 0, "y": 1, "w": 80, "h": 6, "text": "{{ date }}" }]
    },
    "reportFooter": {
      "height": 10,
      "items": [
        {
          "kind": "field",
          "x": 40,
          "y": 2,
          "w": 40,
          "h": 6,
          "field": "totals.sum_amount",
          "format": "currency",
          "style": { "bold": true }
        }
      ]
    },
    "alternateBackground": "#f8fafc"
  }
}
```

| Anahtar                               | Açıklama                                                                                                                                                        |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bant: `height`, `background`, `items` | Yükseklik mm; öğeler banda göre konumlanır                                                                                                                      |
| Bant: `pageBreak`, `keepTogether`     | `"before"`/`"after"` sayfa sonu; `keepTogether` bant sığmazsa sonraki sayfaya taşır                                                                             |
| `pageHeader.repeatHeader`             | Her sayfada yinele (varsayılan açık); `pageHeaderOnFirstPage: false` ilk sayfada gizler; `pageHeaderFirst: true` ilk sayfada rapor başlığının üstüne alır       |
| `groups[]`                            | `field`, `sort`, `dateUnit`, `header`, `footer`, `pageBreak`, `keepTogether`, `repeatHeader` (grup başlığı sayfa başında yinelenir); iç içe gruplar desteklenir |
| Öğe `kind`                            | `label` (metin şablonu), `field` (`field` ya da `expr` + `format`), `line`, `box`, `image` (`src`, `fit`), `component` (`spec`: grafik, barkod, tablo…)         |
| Öğe konumu                            | `x`, `y`, `w`, `h` mm; `when` koşulu (ör. `row.amount < 0`) öğeyi gizler                                                                                        |
| Öğe `style`                           | `fontSize`, `bold`, `italic`, `underline`, `align`, `valign`, `wrap`, `color`, `background`, `border`, `padding`, `lineWidth`, `radius`, `opacity`              |
| `alternateBackground`                 | Çift detay satırlarının arka planı                                                                                                                              |
| `reportFooterAtBottom`                | Rapor altlığını son sayfanın altına yasla                                                                                                                       |

Öğelerin gördüğü kapsam: detayda `row`, `index` (genel sıra), `rowInGroup`, `running.<alan>`
(yürüyen toplam), `odd`; grup bantlarında `group.key`, `group.keyText`, `group.count`, `group.rows`,
`group.sum_x` gibi toplamlar ve `group.parent`; rapor bantlarında `rows`, `count`, `totals`; her
yerde `page`, `pages`, `date`, `title`, `params`. `component` öğesine detay satırı, grubun satırları
ya da tüm satırlar `rows` olarak verilir.

Ekranda sayfalar gerçek boyutta kâğıt olarak çizilir (dar alanda ölçeklenir). PDF ve HTML'de aynı
sayfalama ve konumlar kullanılır; Excel/CSV için detay alanları sütun, grup altlıkları ara toplam
satırı olur. Designer'daki **Bantlar** düğmesi bu düzeni görsel olarak kurar (bkz.
[Designer](#/designer)).

## Parametreler

`parameters` rapor üstünde bir form çizer; değerler ifadelerde ve veri kaynaklarında `params.*`
olarak görünür, başlıkta özetlenir ve dışa aktarıma girer.

```json
{
  "type": "report",
  "title": "Bölge satışları",
  "parameters": [
    {
      "name": "region",
      "label": "Bölge",
      "type": "select",
      "required": true,
      "optionsFrom": { "field": "region" }
    },
    { "name": "from", "label": "Başlangıç", "type": "date", "default": "2026-01-01" },
    { "name": "minAmount", "label": "Alt tutar", "type": "number", "default": 0 }
  ],
  "filters": [
    {
      "expr": "row.region == params.region && row.date >= params.from && row.amount >= params.minAmount"
    }
  ],
  "datasource": {
    "type": "rest",
    "url": "/api/sales?region={{ params.region }}&from={{ params.from }}"
  },
  "components": [{ "type": "table" }]
}
```

| Anahtar                                            | Açıklama                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `name`, `label`, `type`                            | `string`, `number`, `date`, `boolean`, `select`, `multiselect`                                         |
| `default`, `required`, `placeholder`, `help`       | Zorunlu parametre boşsa rapor çizilmez, uyarı gösterilir                                               |
| `options`, `optionsFrom`                           | Sabit seçenekler ya da `{ field }` (veriden tekil değerler) / `{ datasource, valueField, labelField }` |
| `min`, `max`, `step`, `pattern`, `hidden`          | Giriş kısıtları; `hidden` formda görünmez ama `params`'ta bulunur                                      |
| `showParameters`, `autoApply`, `parametersSummary` | Formu gizle; değişince hemen uygula (Uygula düğmesi yok); başlıktaki özet satırları                    |

Dışarıdan değer vermek için `handle.setParams({ region: "Ege" })` çağrılır; rapor veri kaynağı
`params` kullanıyorsa yeniden çeker, aksi halde yeniden hesaplar. `report:params` olayı her
uygulamada yayılır.

## Alt rapor

`subreport`, başka bir raporu bölüm olarak (ya da bant içinde `component` öğesi olarak) gömer. Rapor
tanımı satır içi verilir ya da JSON URL'si olarak yüklenir; `params` eşlemesi üst kapsamdaki
şablonları çözer, satırlar aksi söylenmedikçe üstten devralınır.

```json
{
  "type": "report",
  "title": "Müşteri ekstreleri",
  "components": [
    {
      "type": "subreport",
      "sectionTitle": "Acme",
      "pageBreak": "after",
      "params": { "customer": "{{ rows[0].customer }}" },
      "report": "/reports/customer-statement.json"
    }
  ]
}
```

Alt rapor `embedded` modda çalışır: araç çubuğu çizmez, parametreleri yerel tutar ve dışa aktarımda
üst raporun PDF/Excel/Word/HTML çıktısına katılır. `inheritData: false` üstten satır devralmayı
kapatır.

## Dışa aktarma

```js
const pdf = await handle.export("pdf"); // Blob (application/pdf)
const xlsx = await handle.export("xlsx"); // Blob; her tablo bir sayfa, sayı/tarih tipleri korunur
const docx = await handle.export("docx"); // Blob; Word belgesi (başlık/altlık alanları, tablolar, resimler)
const png = await handle.export("png", { scale: 2 }); // Blob; sayfa görüntüsü
const html = await handle.export("html"); // Blob; bağımsız, stil gömülü HTML
const csv = await handle.export("csv", { separator: ";" }); // ilk tablo (yoksa EXPORT_FAILED)
const model = await handle.export("json"); // çözümlenmiş rapor modeli
download(pdf, "ekstre.pdf");
```

PDF'te grafikler PNG olarak gömülür, tablolar gerçek PDF tabloları olarak sayfalanır ve başlık
satırları her sayfada yinelenir. Excel'de para sütunları sayı biçimi alır, toplam satırları formül
değil değer olarak yazılır.

## Hazır rapor şablonları

`src/reports/templates.js`, muhasebe raporlarını parametreyle üreten fonksiyonlar sunar. Her biri
doğrudan `render()`'a verilebilen bir `report` tanımı döndürür:

| Şablon             | İçerik                                              |
| ------------------ | --------------------------------------------------- |
| `ledgerStatement`  | Cari hesap ekstresi (yürüyen bakiye)                |
| `balanceReport`    | Borç/alacak bakiye listesi                          |
| `agingReport`      | Vade yaşlandırma                                    |
| `vatReport`        | KDV beyan özeti (oran bazında)                      |
| `salesReport`      | Satış raporu (müşteri/ürün kırılımı)                |
| `profitLossReport` | Gelir tablosu                                       |
| `cashBookReport`   | Kasa defteri                                        |
| `stockReport`      | Stok durum                                          |
| `movementReport`   | Stok hareket                                        |
| `executiveSummary` | Yönetici özeti (KPI + grafikler)                    |
| `bandedListReport` | Bantlı liste (sütun planı, grup, toplam, parametre) |
| `invoiceReport`    | Fatura (fatura başına sayfa, KDV'li toplam)         |

```js
import { templates } from "./src/reports/index.js";
render(
  "#app",
  templates.agingReport({ title: "Yaşlandırma", data: openItems, asOf: "2026-03-31" }),
);
```

## Yazdırma

`window.print()` ya da araç çubuğundaki Yazdır, `@page` boyutunu ve kenar boşluklarını `page`
ayarından türetir; `pageBreak` kuralları CSS `break-before/after/inside` olarak uygulanır. Grafikler
yazdırmadan önce `animation: false` ile sabitlenir.

## Şema

```cv-schema report
```
