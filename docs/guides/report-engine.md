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
| `fontFamily`, `fontSize`    | Baskı tipografisi                                                                                                                                      |

### Bölüm anahtarları

Her alt bileşen iki ek anahtar alır: `sectionTitle` (bölüm başlığı) ve `pageBreak` (`"before"`,
`"after"`, `"avoid"`). Alt bileşenler raporun verisini paylaşır; kendi `data`/`datasource`'ları
olabilir.

## Dışa aktarma

```js
const pdf = await handle.export("pdf"); // Blob (application/pdf)
const xlsx = await handle.export("xlsx"); // Blob; her tablo bir sayfa, sayı/tarih tipleri korunur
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

| Şablon             | İçerik                               |
| ------------------ | ------------------------------------ |
| `ledgerStatement`  | Cari hesap ekstresi (yürüyen bakiye) |
| `balanceReport`    | Borç/alacak bakiye listesi           |
| `agingReport`      | Vade yaşlandırma                     |
| `vatReport`        | KDV beyan özeti (oran bazında)       |
| `salesReport`      | Satış raporu (müşteri/ürün kırılımı) |
| `profitLossReport` | Gelir tablosu                        |
| `cashBookReport`   | Kasa defteri                         |
| `stockReport`      | Stok durum                           |
| `movementReport`   | Stok hareket                         |
| `executiveSummary` | Yönetici özeti (KPI + grafikler)     |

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

```cc-schema report
```
