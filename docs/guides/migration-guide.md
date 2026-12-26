# Geçiş Rehberi

Codlook Chart JSON tanımları sürümlenir (`version` alanı; güncel sürüm **1**). Yeni bir spec sürümü
çıktığında eski tanımlar çalışmaya devam eder: `render()` ve `prepareSpec()` kayıtlı geçişleri
sırayla uygular. Bu sayfa geçiş mekanizmasını, 0.1.0 öncesi geliştirme fazları arasındaki
değişiklikleri ve başka araçlardan taşıma ipuçlarını anlatır.

## Spec sürümleri

| Sürüm | Durum  | Not                                                |
| ----- | ------ | -------------------------------------------------- |
| 1     | Güncel | Temel şema, veri hattı anahtarları, tüm bileşenler |

`version` yazılmazsa güncel sürüm varsayılır. Desteklenmeyen (gelecek) bir sürüm
`UNSUPPORTED_VERSION` hatası verir.

## Geçiş API'si

```js
import { CURRENT_SPEC_VERSION, migrate, registerMigration } from "./src/index.js";

// Kütüphane bir sonraki sürümde örneğin `chartType`'ı `chart` yapsaydı:
registerMigration(1, (spec) => {
  const next = { ...spec };
  if ("chartType" in next) {
    next.chart = next.chartType;
    delete next.chartType;
  }
  return next;
});

migrate({ version: 1, type: "chart", chartType: "bar" });
// → { version: 2, type: "chart", chart: "bar" }
```

Geçişler saf fonksiyonlardır, zincirleme çalışır (`1 → 2 → 3`) ve yalnızca kök tanıma uygulanır; iç
içe bileşenler (`components`, `widgets`) kendi `render`/`mountChild` yolunda aynı geçişten geçer.
Uygulamanız kendi geçişlerini de kaydedebilir, örneğin eski bir iç formatı Codlook Chart'a çevirmek
için.

## 0.1.0 öncesi geliştirme fazları

Fazlar arasında kırıcı değişiklik yapılmadı; aşağıdakiler eklemedir:

- Faz 7: `map` bileşeninde üst düzey `latField`/`lngField` kısayolu (tek katman için `layers`
  yazmadan).
- Faz 8: `datasources` haritası ve adlandırılmış kaynaklar; dashboard `templates`/`with`;
  `Handle.update({ theme })` temayı yeniden uygular.
- Faz 9: `parseCsv` Core'a taşındı (`src/core/data/csv.js`); `src/datasource/http.js` aynı
  fonksiyonu yeniden dışa aktarır, eski içe aktarma yolu çalışmaya devam eder.

## Başka araçlardan taşıma

### Doğrudan ECharts seçeneği kullananlar

`chart` bileşeni alan eşlemesinden seçenek üretir; üretilen seçeneğe eklemek istediğiniz özel
ayarları `echarts` anahtarına koyun (derin birleştirilir). Mevcut seçeneğinizi görmek için
`handle.export("option")`.

### Kendi tablo bileşeninden

Sütun tanımlarınızı `columns[]` biçimine çevirin: `field`, `header`, `type`, `format`, `width`,
`align`, `aggregate`. Sunucu tarafı sayfalama kullanıyorsanız veri kaynağında
`pagination.mode: "server"` ve `mapping.total` ayarlayın; tablo tarafında başka değişiklik gerekmez.

### Şablon tabanlı raporlardan

Metin blokları `text` (şablonlu), tablolar `table`, grafikler `chart` olur; başlık/altbilgi
`header`/`footer`, sayfa ayarları `page` altına taşınır. `templates.*` yardımcıları yaygın muhasebe
raporlarını hazır verir.

## Kontrol listesi

1. Tüm tanımları `validate(BASE_SCHEMA, spec)` ve bileşen şemasıyla doğrulayın; anahtar adlarını
   şemanın `properties` listesiyle karşılaştırarak yazım hatalarını yakalayın.
2. Kimlik bilgilerini JSON'dan çıkarın, `render` seçeneklerine taşıyın.
3. `handle.export()` biçimlerini kontrol edin; eski `xlsx` tablo çıktısı için tabloyu bir `report`
   içine alın.
4. Testlerinizi `tests/harness.js` deseniyle yazıp `deno task ci`'ye ekleyin.
