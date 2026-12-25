# Export Engine

Dışa aktarma her bileşenin kendi `export(format, opts)` yöntemidir; `handle.export()` buna
yönlendirir. Ağır kütüphaneler (pdfmake, ExcelJS) yalnızca ilk PDF/Excel çıktısında yüklenir.

## Biçimler

| Bileşen     | Biçimler                                     | Dönüş                                       |
| ----------- | -------------------------------------------- | ------------------------------------------- |
| `report`    | `pdf`, `xlsx`, `html`, `csv`, `json`/`model` | `Blob` (pdf/xlsx/html), `string` (csv/json) |
| `table`     | `csv`, `tsv`, `json`, `rows`                 | `string` / satır dizisi                     |
| `chart`     | `png`, `svg`, `option`                       | `Blob` (png), `string` (svg/option)         |
| `map`       | `png`, `geojson`, `model`/`json`             | `Blob` / `string`                           |
| `dashboard` | `json` (tanım + yerleşim)                    | `string`                                    |
| `designer`  | `json`, `spec`                               | `string` / nesne                            |

```js
import { download } from "./src/index.js";

const pdf = await handle.export("pdf");
download(pdf, "rapor.pdf");

const csv = await handle.export("csv", { separator: ";" });
download(csv, "tablo.csv", "text/csv;charset=utf-8");

const png = await handle.export("png", { pixelRatio: 2, background: "#ffffff" });
```

`download(content, filename, mime)` bir `Blob` ya da metni tarayıcıdan indirtir ve nesne URL'sini
temizler.

## PDF

Rapor modeli pdfmake belge tanımına çevrilir: sayfa boyutu/yönü/kenar boşlukları `page`'den, yürüyen
başlık/altbilgi `header`/`footer` şablonlarından (`{{ page }}`, `{{ pages }}`), filigran
`watermark`'tan gelir. Tablolar gerçek PDF tabloları olarak sayfalanır, başlık satırı her sayfada
yinelenir, toplam satırları kalın yazılır. Grafikler yüksek çözünürlüklü PNG olarak gömülür,
haritalar tuval görüntüsüyle. Türkçe karakterler için gömülü Roboto yazı tipi kullanılır.

## Excel

Her tablo bölümü ayrı bir çalışma sayfası olur (`sectionTitle` sayfa adı). Sütun tipleri korunur:
sayılar sayı biçimiyle (`#,##0.00`), tarihler gerçek tarih hücresi olarak yazılır; başlık satırı
dondurulur, genişlikler içerikten türetilir. KPI satırları ve metinler özet sayfasına yazılır.

## CSV / TSV

UTF-8 BOM ile yazılır (Excel Türkçe karakterleri doğru açar); varsayılan ayırıcı `;` (Türkçe yerelde
virgül ondalık ayırıcıdır). Tırnaklama ve kaçışlar RFC 4180'e göredir. Tablo dışa aktarımı
**görünen** sütunları ve uygulanmış filtre/sıralamayı yansıtır; gizli sütunlar dahil edilmez.

## HTML

Bağımsız bir HTML belgesi: tema değişkenleri ve bileşen stilleri gömülüdür; e-posta eki ya da arşiv
için uygundur. Grafikler SVG/PNG olarak gömülür.

## Rapor araç çubuğu

`report` bileşeni araç çubuğunda PDF, Excel, HTML, Yazdır düğmeleri sunar; `showToolbar: false` ile
gizlenir, `fileName` indirilen dosya adının kökünü belirler. Dışa aktarma hataları `EXPORT_FAILED`
koduyla raporlanır (ör. CSV için tablo olmayan rapor).

## Canlı örnek

Aşağıdaki raporun araç çubuğundan PDF ve Excel indirin:

```json live stack
{
  "type": "report",
  "title": "KDV Özeti",
  "fileName": "kdv-ozeti",
  "data": [
    { "oran": "%1", "matrah": 5000, "kdv": 50 },
    { "oran": "%10", "matrah": 12000, "kdv": 1200 },
    { "oran": "%20", "matrah": 40000, "kdv": 8000 }
  ],
  "components": [
    {
      "type": "table",
      "sectionTitle": "Oran bazında",
      "columns": [
        { "field": "oran", "header": "Oran" },
        {
          "field": "matrah",
          "header": "Matrah",
          "type": "number",
          "format": "currency",
          "aggregate": "sum"
        },
        {
          "field": "kdv",
          "header": "KDV",
          "type": "number",
          "format": "currency",
          "aggregate": "sum"
        }
      ]
    },
    {
      "type": "chart",
      "chart": "pie",
      "sectionTitle": "Dağılım",
      "nameField": "oran",
      "valueField": "kdv",
      "height": 220,
      "animation": false
    }
  ]
}
```

## Sınırlar

- PDF ve Excel üretimi tarayıcıda, ana iş parçacığında çalışır; 50.000 satırı aşan tablolar için
  sunucu tarafı üretim önerilir.
- Harita PNG'si fayans sağlayıcısının CORS izinlerine bağlıdır; izin yoksa yalnızca vektör
  katmanları çizilir ve bu durum `EXPORT_FAILED` ayrıntısında belirtilir.
