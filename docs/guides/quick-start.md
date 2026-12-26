# Hızlı Başlangıç

Bu sayfa beş dakikada ilk grafiği, tabloyu, KPI satırını ve raporu çizer. Her örnek canlıdır: JSON'u
düzenleyin, sonucu hemen görün.

## 1. Grafik

```json live
{
  "type": "chart",
  "chart": "bar",
  "title": "Satış Analizi",
  "data": [
    { "month": "Ocak", "sales": 12000 },
    { "month": "Şubat", "sales": 18000 },
    { "month": "Mart", "sales": 25000 }
  ],
  "xField": "month",
  "yField": "sales"
}
```

`chart` anahtarını `line`, `area`, `pie` veya `donut` yapmayı deneyin. Tüm türler için
[Chart Engine](#/chart-engine).

## 2. Tablo

Aynı veri, `type: "table"` ile sıralanabilir, aranabilir bir tabloya dönüşür. `columns` verilmezse
sütunlar veriden türetilir.

```json live
{
  "type": "table",
  "title": "Aylık satış",
  "data": [
    { "month": "Ocak", "sales": 12000, "region": "Ege" },
    { "month": "Şubat", "sales": 18000, "region": "Marmara" },
    { "month": "Mart", "sales": 25000, "region": "Ege" }
  ],
  "columns": [
    { "field": "month", "header": "Ay" },
    { "field": "region", "header": "Bölge" },
    {
      "field": "sales",
      "header": "Satış",
      "type": "number",
      "format": "currency",
      "aggregate": "sum"
    }
  ],
  "searchable": true,
  "showTotals": true
}
```

## 3. KPI satırı

`row` ve `column` kapsayıcıları veriyi alt bileşenlerle paylaşır. `stat` bir alanı toplar ya da bir
ifadeyi hesaplar.

```json live
{
  "type": "row",
  "data": [
    { "month": "Ocak", "sales": 12000, "cost": 9000 },
    { "month": "Şubat", "sales": 18000, "cost": 12500 },
    { "month": "Mart", "sales": 25000, "cost": 16000 }
  ],
  "components": [
    {
      "type": "stat",
      "label": "Toplam satış",
      "field": "sales",
      "fn": "sum",
      "format": "currency"
    },
    {
      "type": "stat",
      "label": "Toplam maliyet",
      "field": "cost",
      "fn": "sum",
      "format": "currency"
    },
    {
      "type": "stat",
      "label": "Brüt kâr",
      "expr": "sum(rows, 'sales') - sum(rows, 'cost')",
      "format": "currency",
      "colorBySign": true
    },
    {
      "type": "stat",
      "label": "Kâr marjı",
      "expr": "(sum(rows, 'sales') - sum(rows, 'cost')) / sum(rows, 'sales')",
      "format": "percent"
    }
  ]
}
```

## 4. Veri hattı: filtre, sıralama, gruplama

Her bileşen aynı veri hattından geçer: `filters` → `computed` → `groupBy`/`aggregates` → `sort` →
`page`. Bileşenin türü değişse de anahtarlar aynıdır.

```json live
{
  "type": "table",
  "data": [
    { "region": "Ege", "month": "Ocak", "sales": 5000 },
    { "region": "Ege", "month": "Şubat", "sales": 7000 },
    { "region": "Marmara", "month": "Ocak", "sales": 9000 },
    { "region": "Marmara", "month": "Şubat", "sales": 11000 },
    { "region": "Akdeniz", "month": "Ocak", "sales": 2000 }
  ],
  "filters": { "field": "sales", "op": "gte", "value": 3000 },
  "groupBy": "region",
  "aggregates": [{ "field": "sales", "fn": "sum", "as": "sales" }],
  "sort": "-sales",
  "columns": [
    { "field": "region", "header": "Bölge" },
    { "field": "sales", "header": "Satış", "type": "number", "format": "currency" }
  ]
}
```

## 5. Rapor

`report`, bileşenleri basılabilir bir sayfaya yerleştirir; araç çubuğundan PDF, Excel veya HTML
olarak dışa aktarılır.

```json live stack
{
  "type": "report",
  "title": "Aylık Satış Raporu",
  "subtitle": "Mart 2026",
  "company": { "name": "Örnek A.Ş." },
  "data": [
    { "month": "Ocak", "sales": 12000 },
    { "month": "Şubat", "sales": 18000 },
    { "month": "Mart", "sales": 25000 }
  ],
  "components": [
    {
      "type": "text",
      "text": "Bu dönemde {{ count }} ay için toplam {{ format(sum(rows, 'sales'), 'currency') }} satış gerçekleşti."
    },
    {
      "type": "chart",
      "chart": "bar",
      "xField": "month",
      "yField": "sales",
      "height": 200,
      "sectionTitle": "Aylık satış"
    },
    {
      "type": "table",
      "sectionTitle": "Ayrıntı",
      "columns": [
        { "field": "month", "header": "Ay" },
        {
          "field": "sales",
          "header": "Satış",
          "type": "number",
          "format": "currency",
          "aggregate": "sum"
        }
      ]
    }
  ]
}
```

## 6. Uzak veri

`data` yerine `datasource` verin; REST, GraphQL ve WebSocket adaptörleri aynı hattı besler.
Aşağıdaki örnek bu depodaki sahte API'yi (`deno task serve` ile birlikte gelir) kullanır.

```json live
{
  "type": "table",
  "title": "Sahte API'den satışlar",
  "datasource": {
    "type": "rest",
    "url": "/api/sales",
    "params": { "pageSize": 20 },
    "mapping": { "items": "data.items", "total": "data.total" }
  },
  "columns": [
    { "field": "date", "header": "Tarih", "type": "date" },
    { "field": "customer", "header": "Müşteri" },
    { "field": "amount", "header": "Tutar", "type": "number", "format": "currency" }
  ],
  "pagination": true,
  "pageSize": 5
}
```

## JavaScript tarafı

`render()` bir **Handle** döndürür. Olaylara abone olun, veriyi değiştirin, dışa aktarın, yok edin:

```js
import { render } from "./codlook-chart/src/index.js";

const handle = render("#app", spec, {
  theme: "dark",
  locale: "tr-TR",
  onError: (err) => console.error(err.code, err.message),
});

await handle.ready; // kök bileşen çizildi
handle.on("rowClick", (e) => console.log(e.row));
handle.setFilters({ region: "Ege" }); // {{ filters.region }} ile erişilir
handle.setData(newRows); // veriyi değiştir, hattı yeniden çalıştır
handle.update({ title: "Yeni başlık" }); // tanımı kısmen güncelle
const csv = await handle.export("csv"); // bileşene göre csv/xlsx/pdf/png/json
handle.destroy();
```

Devamı: [JSON Yapılandırması](#/json-configuration) ve [Core Engine](#/core-engine).
