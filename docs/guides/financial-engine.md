# Financial Engine

`src/finance/` bir bileşen değil, bir **kütüphanedir**: ondalık para aritmetiği (decimal.js, MIT),
Türkiye vergi kuralları, kur hesapları, cari hesap ve yaşlandırma, faiz/vade ve kârlılık
fonksiyonları. Yüklendiğinde `Decimal` toplayıcılarını ve ifade motoruna finans fonksiyonlarını
kaydeder; böylece tablolar, KPI'lar ve raporlar kayan nokta hatası olmadan hesaplar.

```js
import * as fin from "./src/finance/index.js";

fin.add("0.1", "0.2").toString(); // "0.3"  (0.30000000000000004 değil)
fin.vat(1000, 20).vat.toString(); // "200"
fin.invoiceTotals(lines, { rounding: "lineThenTotal" });
```

Tüm fonksiyonlar `number`, `string` (`"1.234,56"` dahil) ve `Decimal` kabul eder; `Decimal`
döndürür. `toNumber`, `fixed`, `formatValue` ile görüntüye çevrilir.

## Yapılandırma

```js
import { configure, getConfig, ROUNDING_MODES } from "./src/finance/index.js";
configure({ scale: 2, rounding: "HALF_EVEN", precision: 28 });
```

`scale` para yuvarlama basamağı (varsayılan 2), `rounding` modu (`HALF_UP`, `HALF_EVEN`,
`HALF_DOWN`, `UP`, `DOWN`, `CEIL`, `FLOOR`), `precision` iç hassasiyet.

## Para aritmetiği (`money.js`)

| Fonksiyon                                                                                  | Açıklama                                                                              |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `add(...values)`, `subtract(a, b)`, `multiply(a, b)`, `divide(a, b)`                       | Temel işlemler; sıfıra bölme `INVALID_AMOUNT` fırlatır                                |
| `sum(values)`, `sumBy(rows, field)`, `average(values)`, `weightedAverage(values, weights)` | Toplamlar                                                                             |
| `percent(value, rate)`, `percentOf(part, whole)`, `percentChange(previous, current)`       | Yüzde hesapları                                                                       |
| `allocate(amount, weights, opts)`, `split(amount, count, opts)`                            | Kuruş kaybı olmadan dağıtım: en büyük kalan yöntemi, toplam her zaman korunur         |
| `roundingDifference(values, opts)`                                                         | Satır yuvarlamaları ile toplam yuvarlaması arasındaki fark (muhasebe yuvarlama farkı) |

```js
fin.allocate("100.00", [1, 1, 1]).map(String); // ["33.34", "33.33", "33.33"]
```

## Vergi (`tax.js`)

| Fonksiyon                                                      | Açıklama                                                                              |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `vat(net, rate, opts)`                                         | Net → `{ net, vat, gross }`                                                           |
| `vatFromGross(gross, rate, opts)`                              | KDV dahil tutardan iç yüzde ile ayrıştırma                                            |
| `withholdingFraction("7/10")`, `withholding(vatAmount, ratio)` | KDV tevkifatı (kesir olarak)                                                          |
| `stoppage(gross, rate)`                                        | Stopaj; `grossUp(net, rate)` ile brütleştirme                                         |
| `discount(amount, rates, opts)`                                | Ardışık iskontolar (`[10, 5]` → %10 sonra %5)                                         |
| `invoiceLine(line, opts)`                                      | Tek satır: miktar × birim fiyat − iskontolar + KDV (+ tevkifat)                       |
| `invoiceTotals(lines, opts)`                                   | Fatura toplamı, KDV oranı bazında dökümle; `rounding: "lineThenTotal" \| "totalOnly"` |
| `distributeDiscount(lines, amount)`                            | Genel iskontoyu satırlara oransal dağıtır                                             |

```js
const t = fin.invoiceTotals([
  { quantity: 3, unitPrice: "125.50", vatRate: 20, discounts: [10] },
  { quantity: 1, unitPrice: 2000, vatRate: 10, withholding: "5/10" },
]);
// t.net, t.vat, t.withheld, t.payable, t.byRate[{ rate, net, vat }]
```

## Kur (`fx.js`)

`convert(amount, rate)`, `convertBack(amount, rate)`, `crossRate(fromRate, toRate)`,
`convertCross(amount, fromRate, toRate)`, `fxDifference({ amount, bookingRate, paymentRate })` (kur
farkı, kâr/zarar yönüyle), `revalue(items, closingRate)` (dönem sonu değerleme).

## Cari hesap (`ledger.js`)

| Fonksiyon                              | Açıklama                                                  |
| -------------------------------------- | --------------------------------------------------------- |
| `movement(row, fields)`                | Borç/alacak satırını normalize eder                       |
| `runningBalance(rows, opts)`           | Tarih sıralı yürüyen bakiye; `opening` ile devir          |
| `balance(rows, opts)`                  | Toplam borç, alacak, bakiye ve yönü (B/A)                 |
| `carryForward(rows, { asOf })`         | Devir bakiyesi                                            |
| `matchPayments(items, payments, opts)` | FIFO (ya da en eski vade) kapama; kalan açık kalemler     |
| `overdueDays(due, asOf)`               | Vade aşım günü                                            |
| `aging(items, { buckets, asOf })`      | Yaşlandırma: 0–30, 31–60, 61–90, 90+ (özelleştirilebilir) |

```js
fin.aging(openItems, { asOf: "2026-03-31", buckets: [30, 60, 90] });
// { buckets: [{ label: "0-30", total, count }, ...], total }
```

## Faiz ve vade (`interest.js`)

`daysBetween(a, b)`, `simpleInterest({ principal, rate, days })`,
`compoundInterest({ principal, rate, periods })`,
`dueDateDifference({ amount, dueDate, paymentDate, rate })` (vade farkı), `lateCharge(...)` (gecikme
faizi), `averageDueDate(items)` (ortalama vade), `installments({ amount, count, rate, startDate })`
(taksit planı).

## Kârlılık (`profit.js`)

`grossProfit(revenue, cogs)`, `netProfit({ revenue, cogs, expenses })`, `margin(profit, revenue)`,
`markup(price, cost)`, `priceFromMarkup(cost, pct)`, `priceFromMargin(cost, pct)`,
`breakEven({ fixedCosts, price, variableCost })`.

## JSON içinde kullanım

Finans modülü yüklendiğinde ifadelerde `money`, `addMoney`, `subMoney`, `mulMoney`, `divMoney`,
`pctOf`, `pctChange`, `percentAmount`, `vatAmount`, `grossOf`, `netOf`, `vatIncluded`, `discounted`,
`withheldVat`, `convert` fonksiyonları ve `weightedAvg`, `balance` toplayıcıları kullanılabilir.
Modülü bir kez içe aktarmak yeterlidir:

```js
import "./src/finance/index.js";
```

```json live
{
  "type": "table",
  "title": "Fatura satırları",
  "data": [
    { "urun": "Hizmet A", "net": "1250.50", "kdv": 20 },
    { "urun": "Hizmet B", "net": "980.10", "kdv": 10 },
    { "urun": "Ürün C", "net": "333.33", "kdv": 1 }
  ],
  "columns": [
    { "field": "urun", "header": "Kalem" },
    { "field": "net", "header": "Net", "type": "number", "format": "currency", "aggregate": "sum" },
    { "field": "kdv", "header": "KDV %", "type": "number" },
    {
      "field": "kdvTutar",
      "header": "KDV",
      "type": "number",
      "format": "currency",
      "expr": "vatAmount(net, kdv)",
      "aggregate": "sum"
    },
    {
      "field": "brut",
      "header": "Brüt",
      "type": "number",
      "format": "currency",
      "expr": "grossOf(net, kdv)",
      "aggregate": "sum"
    }
  ],
  "showTotals": true
}
```

> **Not:** Bu örnek finans modülünün yüklenmiş olmasını bekler; portal onu önceden içe aktarır.
> Kendi sayfanızda `import "./src/finance/index.js"` satırını eklemezseniz `vatAmount` için
> `UNKNOWN_FUNCTION` hatası alırsınız, sessizce yanlış sonuç değil.

## Doğruluk ve performans

Finans testleri gerçek fatura senaryolarını (çok oranlı KDV, tevkifat, iskonto zinciri, yuvarlama
farkı) kuruş bazında doğrular. 10.000 satırlık `Decimal` toplamı 154 ms, `Number` toplamı 19 ms
ölçülmüştür (`benchmarks/finance.html`); yalnızca para alanlarında `Decimal` kullanın, ölçüm ve
sayım alanlarında `Number` yeterlidir.
