# Faz Raporu: PHASE 5 (Financial Engine)

Tarih: 2026-12-24

## 1. Yapılan İşler

`src/finance/` modülü yazıldı (9 dosya, ~1.400 satır kaynak). decimal.js 10.6.0 (MIT, vendor altında
SHA-256 kilitli) **özel bir klon** ile kullanılır: kütüphane yapılandırması (34 anlamlı basamak,
`halfUp`, üssüz string çıktı) uygulamanın kendi Decimal örneklerine sızmaz. Modül yalnızca import
edildiğinde yüklenir; finans kullanmayan sayfalar 125 KB decimal.js indirmez (ADR-12).

### Decimal çekirdek (`decimal.js`)

- `toDecimal` (katı: sayısal olmayan metin `INVALID_AMOUNT` fırlatır), `parseDecimal` (veri hattı
  için esnek: null), `normalizeNumeric` (`1.234,56`, `1,234.56`, `(1.234,56)`, `₺`, `TL`, `100-`),
  kanonik `"1234.56"` metinleri için hızlı yol.
- Açık yuvarlama: `round(v, { scale, rounding })`, 9 mod
  (`up, down, ceil, floor, halfUp, halfDown, halfEven, halfCeil, halfFloor`),
  `configure({ precision, scale, rounding })` ile global varsayılanlar; `fixed`, `toNumber`
  (yalnızca görselleştirme için), `compare`, `sign`, `abs`, `negate`, `min`, `max`.
- Null kuralı: boş değer null kalır; yalnızca `add/subtract` (defter satırı mantığı) null'u 0 sayar;
  `multiply/divide` null döndürür; sıfıra bölme `Infinity` değil null.

### Para aritmetiği (`money.js`)

Toplama, çıkarma, çarpma, bölme, yüzde (`percent`, `percentOf`, `percentChange`),
`sum`/`average`/`weightedAverage` (ağırlıklı ortalama, kuruş kaybetmeyen **`allocate`** (en büyük
kalan yöntemi) ve `split`, `roundingDifference` (yuvarlama farkının muhasebeleştirilmesi için).

### Vergi ve fatura (`tax.js`)

`vat`, `vatFromGross` (KDV dahil → hariç), ardışık `discount` (e-fatura uygulaması: %10 sonra %5 →
85,50), KDV `withholding` (tevkifat; `"7/10"`, `0.7`, `70`, `{numerator, denominator}`),
`stoppage`/`grossUp` (stopaj ve brütleştirme), `invoiceLine` (brüt → oran iskontoları → tutar
iskontosu → KDV → tevkifat; KDV dahil birim fiyat), `invoiceTotals` (belge toplamları + KDV oranı
bazında döküm), `distributeDiscount`.

### Döviz (`fx.js`)

`convert`, `convertBack`, `crossRate`, `convertCross`, `fxDifference` (alacak/borç yönüne göre kur
karı/zararı), `revalue` (dönem sonu değerleme).

### Cari hesap (`ledger.js`)

`movement`, `runningBalance` (yürüyen bakiye, giriş satırları değişmez), `balance`
(borç/alacak/bakiye/yön), `carryForward` (devir ve dönem kapanışı), `matchPayments` (FIFO/LIFO
tahsilat eşleme: ödenen/kalan/kısmi/açık + eşlenmemiş fazla), `overdueDays`, `aging` (yaşlandırma
dilimleri, özelleştirilebilir sınır ve etiketler).

### Faiz ve vade (`interest.js`)

`simpleInterest` (365/360 bazı), `compoundInterest`, `dueDateDifference` (vade farkı: aylık oran ×
gün/30 veya yıllık oran), `lateCharge`, `averageDueDate` (ortalama vade), `installments` (eşit
taksit planı; son taksit yuvarlama kalanını alır, toplam tam eşittir).

### Kâr-zarar (`profit.js`)

`grossProfit`, `netProfit` (faaliyet kârı, vergi öncesi, net, marjlar), `margin`, `markup`,
`priceFromMarkup`, `priceFromMargin`, `breakEven`.

### Veri hattına takılma (`aggregators.js`, `functions.js`)

- Finans modülü import edilince çekirdek `sum/avg/min/max/median` toplayıcıları decimal sürümleriyle
  değişir; `weightedAvg` (`options.weight`) ve `balance` (`options.debit/credit`) eklenir.
  `options.scale/rounding` ile sonuç yuvarlanır; DataGrid alt/genel toplamları ve grafikler
  değişiklik gerektirmeden decimal sonuç alır (grafikler `num()` ile Number'a çevirir, formatlayıcı
  Decimal'i tam yazar).
- İfade dilinde 18 fonksiyon:
  `money, roundMoney, addMoney, subMoney, mulMoney, divMoney, pctOf, pctChange, percentAmount, vatAmount, grossOf, netOf, vatIncluded, discounted, withheldVat, convert, fxDiff`.
  Örnek: `{{ format(grossOf(net, 20), 'currency') }}`.

### Çekirdekte yapılan değişiklikler

- `safe.js`: decimal.js örnekleri kendi `constructor` özelliğini taşır; `isOpaqueValue` ile bu değer
  nesneleri kirlilik taramasında atlanır ve `cloneJson` referansı korur (aksi halde spec verisindeki
  Decimal'ler reddediliyor veya düz nesneye bozuluyordu).
- `errors.js`: `INVALID_AMOUNT` hata kodu.
- `tests/core/data.test.js` ve `tests/datagrid/model.test.js`: sayısal toplayıcı sonuçları
  `Number()` üzerinden karşılaştırılır (tarayıcı koşucusu tüm dosyaları yükler, finans modülü
  toplayıcıları değiştirir).

## 2. Değişen Dosyalar

Yeni: `src/finance/{index,decimal,money,tax,fx,ledger,interest,profit,aggregators,functions}.js`,
`tests/finance/{decimal,money,tax,ledger,integration}.test.js`, `examples/finance.html`,
`benchmarks/finance.html`, `reports/PHASE-05.md`.

Değişen: `src/core/safe.js`, `src/core/errors.js`, `tests/core/safe.test.js`,
`tests/core/data.test.js`, `tests/datagrid/model.test.js`, `tests/manifest.js`, `ROADMAP.md`,
`CHANGELOG.md`, `README.md`.

## 3. Test Sonuçları

| Ortam                                            | Sonuç                                                                                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `deno task test`                                 | 96 geçti, 0 başarısız, 18 atlandı (DOM gerektiren)                                                                                         |
| `tests/index.html` (Chromium 156)                | 114 geçti, 0 başarısız (1.348 ms)                                                                                                          |
| `deno task check` (strict JSDoc)                 | 85 dosya, hata yok                                                                                                                         |
| `deno lint`, `deno fmt --check`, `vendor:verify` | temiz                                                                                                                                      |
| `examples/finance.html`                          | 5 / 5 örnek; hücre düzenleme → toplamlar yeniden hesaplanıyor (120 → 200 adet: ₺25.831,75 → ₺32.219,63); açık/koyu tema; konsolda hata yok |

Finans testleri (27 test, ~330 doğrulama): Türkçe/İngilizce/muhasebe biçimli metin ayrıştırma,
0,1+0,2 ve 19,99×100 gibi float tuzakları, 9 yuvarlama modu, negatif yuvarlama, `configure`
doğrulaması, null/boş/`NaN`/`Infinity`/nesne girişleri, sıfıra bölme, kuruş kaybetmeyen dağıtım (97
parçalı), ardışık iskonto sınırları (0/100/aralık dışı), tevkifat oran biçimleri, KDV dahil/hariç
tersinirlik, e-fatura satır sırası, KDV oran dökümü, devir/dönem kesimi, FIFO/LIFO kısmi eşleme,
yaşlandırma dilimleri (özel sınırlar, vadesiz), kur karı/zararı yönü, faiz bazları, taksit toplam
eşitliği, kâr marjları ve başabaş; toplayıcı değişimi, pipeline grup toplamları, formatlama ve ifade
fonksiyonlarının Number operatörleriyle uyumu.

## 4. Performans (gerçek ölçüm)

Ortam: Windows 11, Chromium 156, `benchmarks/finance.html`, 3 tekrar medyanı, senkron ölçüm.
"Pipeline" = 2 seviye gruplama + `sum` + `avg`.

|   Satır | Number sum (ms) | Decimal sum (ms) | Pipeline Number (ms) | Pipeline Decimal (ms) | invoiceLine (ms) | runningBalance (ms) | aging (ms) |
| ------: | --------------: | ---------------: | -------------------: | --------------------: | ---------------: | ------------------: | ---------: |
|   1.000 |             0,2 |              1,6 |                  3,7 |                   8,0 |             11,3 |                 2,7 |        2,4 |
|  10.000 |             0,7 |             10,0 |                 10,1 |                  84,9 |            124,4 |                32,8 |       34,9 |
| 100.000 |            14,4 |            108,0 |                159,3 |               1.643,7 |          1.417,1 |               417,9 |      382,7 |

Yorum: decimal toplama Number'a göre ~8–10 kat yavaştır; 100.000 satırlık tam fatura hesabı
(iskonto + KDV + tevkifat, satır başına ~12 decimal işlem) 1,4 s sürer. Kanonik metinler için
eklenen hızlı yol pipeline süresini 1.987 → 1.644 ms'ye indirdi. Bu maliyet yalnızca finans modülü
import edildiğinde ödenir; Faz 11'de grup toplayıcılarının Web Worker'a taşınması değerlendirilecek.

## 5. Eksikler ve Notlar

- İfade dilinin `+ - * /` operatörleri Number kalır; tam hesap için `addMoney/mulMoney…` kullanılır
  (operatör düzeyinde decimal Faz 11'de değerlendirilecek).
- `stat` bileşeninin `value` şeması sayı/metin kabul eder; Decimal değer `fixed()` ile metne
  çevrilerek verilir.
- Para birimine göre otomatik ondalık (JPY 0, KWD 3) yok; `scale` elle verilir.
- ÖTV, damga vergisi ve konaklama vergisi gibi diğer vergiler kapsam dışı (KDV, tevkifat, stopaj
  var).
- Sanal kaydırmalı grid'de 100.000+ satır decimal alt toplam 1,6 s; Number toplayıcı isteyen
  uygulamalar finans modülünü import etmez.
- Hiçbir commit yapılmadı.

## 6. Sonraki Faz

PHASE 6 – Report Engine: rapor şeması (başlık, logo, tarih aralığı, filtre özeti, header/footer,
sayfa numarası), çok seviyeli gruplama/alt toplam/genel toplam düzeni, finansal rapor şablonları
(cari ekstre, yaşlandırma, KDV, kâr-zarar), pdfmake ile PDF ve ExcelJS ile Excel export, yazdırma
CSS'i, geçmiş sürüm şemalarının geriye dönük uyumluluğu.
