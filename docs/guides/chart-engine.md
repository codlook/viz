# Chart Engine

`chart` bileşeni Apache ECharts (Apache-2.0) üzerine kuruludur ve tembel yüklenir. 17 grafik türü,
finansal ön ayarlar, eşik ve referans çizgileri, drill-down, büyük veri modu ve PNG/SVG dışa aktarma
sağlar. Veri hattı (`filters`, `groupBy`, `aggregates`, `sort`) diğer bileşenlerle aynıdır.

## Grafik türleri

`chart`: `line`, `area`, `bar`, `column`, `hbar`, `pie`, `donut`, `scatter`, `bubble`, `radar`,
`funnel`, `gauge`, `treemap`, `heatmap`, `waterfall`, `sankey`, `candlestick`.

```json live
{
  "type": "chart",
  "chart": "line",
  "title": "Gelir ve gider",
  "data": [
    { "ay": "Oca", "gelir": 120, "gider": 90 },
    { "ay": "Şub", "gelir": 135, "gider": 100 },
    { "ay": "Mar", "gelir": 150, "gider": 95 },
    { "ay": "Nis", "gelir": 142, "gider": 110 }
  ],
  "xField": "ay",
  "yFields": ["gelir", "gider"],
  "smooth": true,
  "area": true,
  "format": "currency",
  "legend": true,
  "height": 280
}
```

`chart` değerini `bar`, `area`, `hbar` ya da `radar` yaparak aynı veriyi farklı türlerde görün.

## Alan eşlemesi

| Tür                                                                       | Zorunlu alanlar                                                 | İsteğe bağlı                                                                                |
| ------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `line`, `area`, `bar`, `column`, `hbar`, `scatter`, `bubble`, `waterfall` | `xField` + `yField`/`yFields` ya da `series`                    | `seriesField` (uzun formattan seri üret), `sizeField` (bubble), `stacked`, `percentStacked` |
| `pie`, `donut`, `funnel`, `gauge`                                         | `nameField` + `valueField`                                      | `radius`, `roseType`, `min`/`max` (gauge)                                                   |
| `treemap`                                                                 | `nameField` + `valueField`                                      | `parentField`/`idField` (hiyerarşi)                                                         |
| `heatmap`                                                                 | `xField`, `yField`, `valueField`                                | `min`, `max`, `colors`                                                                      |
| `sankey`                                                                  | `sourceField`, `targetField`, `valueField`                      |                                                                                             |
| `candlestick`                                                             | `dateField`, `openField`, `closeField`, `lowField`, `highField` | `dataZoom`                                                                                  |

### Seri tanımları

`series` dizisi her seriye ad, tür, renk, eksen ve stil verir; karma grafikler böyle yapılır.

```json live
{
  "type": "chart",
  "chart": "bar",
  "title": "Satış (sütun) ve hedef (çizgi)",
  "data": [
    { "ay": "Oca", "satis": 120, "hedef": 110, "marj": 0.21 },
    { "ay": "Şub", "satis": 135, "hedef": 120, "marj": 0.24 },
    { "ay": "Mar", "satis": 118, "hedef": 130, "marj": 0.18 }
  ],
  "xField": "ay",
  "series": [
    { "field": "satis", "name": "Satış", "type": "bar" },
    { "field": "hedef", "name": "Hedef", "type": "line", "dashed": true },
    { "field": "marj", "name": "Marj", "type": "line", "yAxisIndex": 1, "smooth": true }
  ],
  "yAxes": [{ "format": "number" }, { "format": "percent", "position": "right" }],
  "labels": true
}
```

### Uzun format

Satırlar `(x, seri, değer)` biçimindeyse `seriesField` ile her kategori bir seriye dönüşür;
`groupBy` + `aggregates` ile önce özetlemek de mümkündür.

```json live
{
  "type": "chart",
  "chart": "bar",
  "stacked": true,
  "data": [
    { "ay": "Oca", "kanal": "Web", "tutar": 50 },
    { "ay": "Oca", "kanal": "Mağaza", "tutar": 70 },
    { "ay": "Şub", "kanal": "Web", "tutar": 65 },
    { "ay": "Şub", "kanal": "Mağaza", "tutar": 60 },
    { "ay": "Mar", "kanal": "Web", "tutar": 80 },
    { "ay": "Mar", "kanal": "Mağaza", "tutar": 55 }
  ],
  "xField": "ay",
  "yField": "tutar",
  "seriesField": "kanal",
  "height": 260
}
```

## Finansal ön ayarlar

`preset`, muhasebe grafiklerini tek anahtarla kurar. Varsayılan alan adları parantez içinde;
`fields` ile değiştirilir.

| Ön ayar              | Ne çizer                             | Alanlar                                      |
| -------------------- | ------------------------------------ | -------------------------------------------- |
| `income-expense`     | Gelir/gider sütunları + net çizgisi  | `income`, `expense`                          |
| `collection-payment` | Tahsilat/ödeme + net                 | `collection`, `payment`                      |
| `debit-credit`       | Borç/alacak + yürüyen bakiye         | `debit`, `credit`                            |
| `cash-flow`          | Giriş/çıkış + kümülatif nakit        | `inflow`, `outflow`, `cumulative`; `opening` |
| `profit-loss`        | Gelir, maliyet, kâr                  | `revenue`, `cost`                            |
| `balance`            | Bakiye alanı; pozitif/negatif renkli | `balance`                                    |
| `budget-actual`      | Bütçe/gerçekleşen + sapma            | `budget`, `actual`                           |

```json live
{
  "type": "chart",
  "preset": "cash-flow",
  "title": "Nakit akışı",
  "data": [
    { "ay": "Oca", "giris": 100, "cikis": 80 },
    { "ay": "Şub", "giris": 90, "cikis": 110 },
    { "ay": "Mar", "giris": 140, "cikis": 95 },
    { "ay": "Nis", "giris": 120, "cikis": 100 }
  ],
  "xField": "ay",
  "fields": { "inflow": "giris", "outflow": "cikis" },
  "opening": 50,
  "format": "currency"
}
```

## Eşikler, referans çizgileri, bantlar

```json live
{
  "type": "chart",
  "chart": "line",
  "data": [
    { "gun": "Pzt", "stok": 420 },
    { "gun": "Sal", "stok": 380 },
    { "gun": "Çar", "stok": 290 },
    { "gun": "Per", "stok": 240 },
    { "gun": "Cum", "stok": 180 }
  ],
  "xField": "gun",
  "yField": "stok",
  "thresholds": [{ "value": 250, "label": "Kritik stok", "color": "#dc2626" }],
  "referenceLines": [{ "value": 300, "label": "Hedef" }],
  "bands": [{ "from": 0, "to": 250, "color": "#dc2626", "opacity": 0.08, "label": "Risk" }],
  "height": 260
}
```

`thresholds` eşiği geçen noktaları renklendirir; `referenceLines` yatay/dikey işaret çizgileri,
`bands` gölgeli aralıklar ekler.

## Drill-down

`drillDown.levels`, tıklandığında bir sonraki alana göre yeniden gruplar; kırıntı yolu geri dönmeyi
sağlar. `drill` olayı her seviyede yayımlanır.

```json live
{
  "type": "chart",
  "chart": "bar",
  "title": "Bölge → şehir → müşteri (tıklayın)",
  "data": [
    { "bolge": "Ege", "sehir": "İzmir", "musteri": "A", "tutar": 40 },
    { "bolge": "Ege", "sehir": "İzmir", "musteri": "B", "tutar": 25 },
    { "bolge": "Ege", "sehir": "Aydın", "musteri": "C", "tutar": 15 },
    { "bolge": "Marmara", "sehir": "İstanbul", "musteri": "D", "tutar": 90 },
    { "bolge": "Marmara", "sehir": "Bursa", "musteri": "E", "tutar": 35 }
  ],
  "xField": "bolge",
  "yField": "tutar",
  "aggregate": "sum",
  "drillDown": { "levels": ["bolge", "sehir", "musteri"] }
}
```

## Eksenler, biçim, etkileşim

| Anahtar                                    | Açıklama                                                                                                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xAxis`, `yAxis`, `yAxes`                  | Eksen başlığı, `format`, `min`/`max`, `position`, `xAxisType` (`category`/`time`/`value`)                                                                                     |
| `format`                                   | Değer biçimi: tooltip, etiket ve eksende kullanılır; değer ekseni etiketleri varsayılan olarak compact ("600 B", "2,5 Mn"), `yAxis.format.notation: "standard"` ile tam biçim |
| `legend`, `tooltip`, `crosshair`, `labels` | `true`/`false` ya da nesne                                                                                                                                                    |
| `dataZoom`                                 | `true`, `"slider"`, `"inside"` ya da nesne                                                                                                                                    |
| `toolbox`                                  | ECharts araç kutusu (kaydet, yakınlaştır)                                                                                                                                     |
| `colors`, `colorField`                     | Palet ya da satır başına renk alanı                                                                                                                                           |
| `animation`                                | Varsayılan `true`; testlerde ve rapor baskısında `false`                                                                                                                      |
| `renderer`                                 | `canvas` (varsayılan) ya da `svg`                                                                                                                                             |
| `largeThreshold`                           | Bu satır sayısını aşan seriler ECharts "large" moduna geçer (varsayılan 10.000)                                                                                               |
| `echarts`                                  | Oluşturulan seçeneğe en son derin birleştirilen ham ECharts nesnesi (kaçış kapağı)                                                                                            |

## Olaylar ve API

```js
handle.on("click", (e) => console.log(e.name, e.value, e.row));
handle.on("drill", (e) => console.log(e.level, e.path));
const png = await handle.export("png", { pixelRatio: 2, background: "#fff" });
const svg = await handle.export("svg"); // renderer "svg" ile
const option = await handle.export("option"); // ECharts seçeneği (JSON metni)
```

Grafik, kapsayıcısı yeniden boyutlandığında `ResizeObserver` ile kendini yeniden çizer; `height`
sayı (px) ya da `"100%"` olabilir.

## Performans

ECharts tek seferde tembel yüklenir (yaklaşık 1,1 MB sıkıştırılmamış). Ölçülen değerler için
[Performans](#/performance). 10.000'den fazla noktası olan seriler için `largeThreshold` ve
`sampling` otomatik devreye girer; `animation: false` ilk çizimi hızlandırır.

## Şema

```cc-schema chart
```
