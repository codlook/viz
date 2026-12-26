# Giriş

Codlook VIZ, **JSON tanımıyla çalışan**, açık kaynaklı (MIT), tarayıcı-native bir raporlama, iş
zekâsı ve veri görselleştirme motorudur. Derleme adımı ve Node.js gerektirmez: ES modülleri doğrudan
tarayıcıda çalışır. Muhasebe, finans, ticaret ve stok yazılımlarının ihtiyaç duyduğu grafik, veri
tablosu, harita, finansal hesaplama, basılabilir rapor, dashboard ve dışa aktarma yeteneklerini tek
bir `render()` çağrısının arkasında toplar. Pivot tablo, şemadan üretilen TypeScript tipleri ve
eklenti noktaları (bkz. Eklentiler) 0.2.0 ile gelir.

```cv-version
```

## Neden Codlook VIZ?

- **Tek JSON, tüm bileşenler.** Grafik, tablo, harita, rapor ve dashboard aynı temel şemayı
  paylaşır: `data`, `datasource`, `filters`, `sort`, `groupBy`, `aggregates`, `computed`, `theme`.
  Bir bileşende öğrendiğiniz her şey diğerlerinde geçerlidir.
- **Sunucu bağımsız.** REST, GraphQL, WebSocket veya düz JSON; veri nereden gelirse gelsin aynı veri
  hattından geçer.
- **Güvenli varsayılanlar.** `eval` yok, `Function` yok; ifadeler kendi ayrıştırıcımızla çalışır,
  HTML beyaz listeden geçer, URL'ler denetlenir, kimlik bilgileri JSON'a yazılamaz.
- **Finans odaklı.** Ondalık para aritmetiği, KDV/stopaj/tevkifat kuralları, kur farkı, cari hesap
  yaşlandırma ve vade hesapları motorun parçasıdır.
- **Ticari lisans yok.** Tüm bağımlılıklar MIT, Apache-2.0 veya BSD lisanslıdır ve `vendor/` altında
  SHA-256 ile kilitlenir.

## İlk örnek

Aşağıdaki tanımı düzenleyin; grafik her tuş vuruşunda yeniden çizilir. Bu portaldaki her canlı
örnek, kütüphanenin gerçek `render()` çağrısıdır.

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

## Modüller

| Modül            | Tür                                     | Ne sağlar                                                                                     |
| ---------------- | --------------------------------------- | --------------------------------------------------------------------------------------------- |
| Core Engine      | `stat`, `text`, `html`, `row`, `column` | `render()`, şema doğrulama, veri hattı, ifade motoru, tema, registry                          |
| Chart Engine     | `chart`                                 | ECharts tabanlı 17 grafik türü, finansal ön ayarlar, drill-down                               |
| DataGrid         | `table`                                 | Sanal kaydırma, sıralama, filtre, gruplama, alt toplam, düzenleme, CSV/TSV/JSON               |
| Map Engine       | `map`                                   | Leaflet tabanlı işaretçi, küme, ısı, choropleth (Türkiye il/ilçe), rota katmanları            |
| Financial Engine | kütüphane                               | Decimal para, vergi, kur, cari hesap, faiz, kârlılık fonksiyonları ve ifade fonksiyonları     |
| Report Engine    | `report`, `subreport`                   | Sayfa düzeni, bantlı düzen, parametreler, alt rapor, PDF/Excel/Word/HTML/CSV/PNG dışa aktarma |
| Dashboard        | `dashboard`                             | Izgara yerleşimi, sürükle-bırak düzenleme, global filtreler, çapraz filtre, sayfalar          |
| DataSource       | `rest`, `graphql`, `websocket`          | Sayfalama, önbellek, yeniden deneme, kimlik sağlayıcıları, canlı veri                         |
| Designer         | `designer`                              | Sürükle-bırak tasarımcı, şema tabanlı özellik paneli, JSON editörü, önizleme                  |

## Nasıl ilerlemeli?

1. [Kurulum](#/installation) ile dosyaları projenize alın.
2. [Hızlı Başlangıç](#/quick-start) ile ilk grafiği, tabloyu ve raporu çizin.
3. [JSON Yapılandırması](#/json-configuration) ile tüm bileşenlerin paylaştığı anahtarları öğrenin.
4. İhtiyacınız olan motorun sayfasına geçin ve [Playground](#/playground)'da deneyin.

> **Not:** Bu portal, Codlook VIZ'in kendi bileşenleriyle çizilir. Üstteki sürüm kartları `stat`,
> API referansındaki özellik tabloları `table`, örnek galerisi `row` + `html` bileşenidir.
> Kütüphanenin desteklemediği hiçbir özellik burada varmış gibi gösterilmez; her JSON örneği test
> paketinde şemaya karşı doğrulanır.
