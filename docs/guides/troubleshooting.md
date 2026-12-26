# Sorun Giderme

Hatalar `CodlookChartError` olarak fırlatılır ya da `onError` seçeneğine iletilir; bileşen içi hatalar
yerinde kırmızı `.cc-error` kutusuyla görünür. Önce `code` alanına bakın.

## Hata kodları

| Kod                   | Anlamı                                                                          | Çözüm                                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SCHEMA_INVALID`      | Tanım şemaya uymuyor; `details.path` sorunlu anahtarı gösterir (`$.aggregates`) | Mesajdaki beklenen türü verin. Sık görülen: `aggregates` nesne değil **dizi** (`[{ field, fn, as }]`), `computed` dizi (`[{ field, expr }]`), `chart` yerine yanlış anahtar |
| `UNSAFE_KEY`          | `__proto__`, `constructor`, `prototype` anahtarı                                | Tanımı üreten kodu düzeltin; bu anahtarlar hiçbir seviyede kabul edilmez                                                                                                    |
| `UNKNOWN_COMPONENT`   | `type` kayıtlı değil                                                            | `src/index.js` üzerinden içe aktardığınızdan ya da `registerComponent` çağırdığınızdan emin olun                                                                            |
| `UNKNOWN_DATASOURCE`  | `datasource.type` kayıtlı değil ya da `datasources` içinde ad yok               | Adı ve türü kontrol edin                                                                                                                                                    |
| `UNKNOWN_AGGREGATOR`  | `fn` tanınmıyor                                                                 | `sum`, `avg`, `min`, `max`, `count`, `countDistinct`, `first`, `last`, `median`, `list`; finans için modülü içe aktarın                                                     |
| `UNKNOWN_FUNCTION`    | İfadede bilinmeyen fonksiyon                                                    | Yazımı kontrol edin; `vatAmount` gibi finans fonksiyonları için `import "./src/finance/index.js"`                                                                           |
| `EXPRESSION_SYNTAX`   | İfade ayrıştırılamadı                                                           | Tırnaklar ve parantezler; `{{ }}` içinde tek tırnak kullanın                                                                                                                |
| `EXPRESSION_RUNTIME`  | Çalışma zamanı hatası (null üzerinde alan, güvensiz erişim)                     | `coalesce`, `isNull`, `defaultTo` ile koruyun                                                                                                                               |
| `TARGET_NOT_FOUND`    | `render` hedefi yok                                                             | Seçiciyi ve DOM'un hazır olduğunu kontrol edin                                                                                                                              |
| `UNSAFE_URL`          | `javascript:`, `file:` vb.                                                      | Yalnızca `http(s)`/`ws(s)`/göreli                                                                                                                                           |
| `DATASOURCE_FAILED`   | HTTP hatası, zaman aşımı, GraphQL `errors`, soket kopması                       | `details.status`/`url`; CORS, kimlik ve `timeout`/`retry` ayarları                                                                                                          |
| `UNSUPPORTED_VERSION` | Spec sürümü kütüphaneden yeni                                                   | Kütüphaneyi güncelleyin                                                                                                                                                     |
| `COMPONENT_FAILED`    | Bileşen çizimi fırlattı                                                         | Konsoldaki iç hataya bakın; genellikle alan adı yanlış                                                                                                                      |
| `EXPORT_FAILED`       | Dışa aktarma başarısız                                                          | Biçim bileşence destekleniyor mu, CSV için raporda tablo var mı, harita fayansları CORS izinli mi                                                                           |
| `INVALID_AMOUNT`      | Finans fonksiyonuna geçersiz tutar/sıfıra bölme                                 | Girdiyi `parseDecimal` ile denetleyin                                                                                                                                       |

## Belirtiler

### Hiçbir şey görünmüyor, konsol boş

- Hedef öğenin yüksekliği 0 olabilir (grafik/harita için `height` verin).
- Sayfa `file://` ile açıldı; bir sunucu kullanın.
- `ready` beklenmeden `destroy` çağrıldı.

### "Failed to fetch" / CORS

Tarayıcı isteği API alanına gider; sunucu `Access-Control-Allow-Origin` döndürmeli ve çerez
kullanıyorsanız `credentials: "include"` + `Allow-Credentials` ayarlanmalıdır. Geliştirmede aynı
kökten proxy'leyin.

### Vendor dosyası yüklenemedi (404)

`vendor/` dizini `src/` ile aynı kökte değilse `setVendorBase()` ile konumu verin;
`deno task vendor:verify` ile bütünlüğü kontrol edin.

### Grafik gizli sekmede boş kaldı

ECharts 0×0 alanda çizmez; sekme görünür olunca `ResizeObserver` tetikler. Sekme bileşeninizden
`handle.instance.resize?.()` çağırmak da mümkündür.

### Türkçe sıralama / büyük-küçük harf

Sıralama ve arama `tr` yerel karşılaştırmasıyla çalışır (`İ/ı`, `ş`, `ğ`). Farklı yerel için
`locale` seçeneğini değiştirin.

### Tarih sütunu sıralaması yanlış

`type: "date"` vermeden metin sıralanır; ISO olmayan biçimler için `computed` ile normalize edin.

### Decimal ve Number karışımı

Finans fonksiyonları `Decimal` döndürür; `toNumber` ile sayıya çevirmeden `===` karşılaştırmayın.
Toplayıcılar `Decimal` değerleri korur, `formatValue` ikisini de biçimler.

### Dashboard yerleşimim kaydedilmiyor

`storage.key` verilmemiş ya da `mode: "none"`; ayrıca Sıfırla düğmesi kaydı siler. Özel tarayıcı
modunda `localStorage` kullanılamayabilir; hata `onError`'a düşer.

### Designer'da alan seçici boş

Örnek veri yok: Veri sekmesinden JSON/CSV yapıştırın, bir veri kaynağını **Test** edin ya da `data`
verin. Uzak kaynaklarda ilk 500 satır örneklenir (`sampleLimit`).

### Testler tarayıcıda çalışmıyor

`tests/manifest.js` listesine dosyayı eklediniz mi? Sunucu `http://localhost:4173` üzerinde mi?
Sahte API gerektiren testler `scripts/mock-api.js` ile birlikte çalışır.

## Hata ayıklama ipuçları

```js
render(el, spec, {
  strict: true, // bileşen hataları yerinde gösterilmekle kalmasın, fırlatılsın
  onError: (err) => console.error(err.code, err.message, err.details),
});
handle.on("error", (e) => console.warn(e));
handle.on("retry", (e) => console.info("yeniden deneme", e));
const prepared = prepareSpecSync(spec); // varsayılanlar uygulanmış tanım
```

Hâlâ çözülemiyorsa [Katkı](#/contributing) sayfasındaki adımlarla, tanımı ve konsol çıktısını içeren
bir sorun kaydı açın.
