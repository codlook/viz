# SSS

## Genel

### Node.js, npm ya da bir bundler gerekir mi?

Hayır. Kaynak dosyalar doğrudan tarayıcıda çalışan ES modülleridir. Deno yalnızca geliştirme
görevleri (test, lint, tip denetimi) içindir ve kütüphaneyi kullananlar için gerekmez.

### Lisans nedir? Ticari projede kullanabilir miyim?

Codlook Chart MIT lisanslıdır. Bağımlılıkları da izin verici lisanslıdır: ECharts (Apache-2.0), Leaflet
(BSD-2-Clause), Leaflet.markercluster, decimal.js, ExcelJS, pdfmake (MIT), Türkiye GeoJSON
(Apache-2.0). Tam liste [Kurulum](#/installation) sayfasında ve `LICENSE-AUDIT.md` dosyasındadır.
Ticari lisanslı bağımlılık yoktur.

### Hangi tarayıcılar desteklenir?

ES modülleri, `ResizeObserver`, `IntersectionObserver` ve CSS `color-mix()` destekleyen güncel
Chromium, Firefox ve Safari sürümleri. Internet Explorer desteklenmez.

### Dosya sistemi üzerinden (`file://`) açabilir miyim?

Hayır; tarayıcılar `file://` altında ES modülü ve `fetch` izni vermez. `deno task serve` ya da
herhangi bir statik sunucu kullanın.

## JSON ve veri

### `data` yerine veriyi sonradan verebilir miyim?

Evet: `render(el, spec, { data })` ya da `handle.setData(rows)`. Uzak veri için `datasource`
kullanın.

### Aynı veriyi birden çok bileşende nasıl paylaşırım?

Bileşenleri bir `row`, `column`, `report` ya da `dashboard` içine koyun ve veriyi kapsayıcıya verin;
ya da `datasources` haritasında adlandırıp bileşenlerde `datasource: "ad"` ile seçin. Aynı adı
kullanan bileşenler tek istek paylaşır.

### Filtreleri dışarıdan nasıl kontrol ederim?

`handle.setFilters({ bolge: "Ege" })`. Değerler ifadelerde `filters.bolge` olarak görünür, dashboard
filtre çubuğuyla birleşir ve şablonlu veri kaynaklarını yeniden tetikler.

### Tarih alanları metin olarak geliyor, ne yapmalıyım?

ISO (`2026-03-01`) ve `dd.MM.yyyy` biçimleri `type: "date"` sütunlarda ve `date` fonksiyonuyla
ayrıştırılır. Farklı bir biçim için `computed` ile `date(alan)` ya da `formatDate` kullanın.

### Ondalık virgüllü sayılar ("1.234,56")?

`parseNumber` Türkçe biçimi tanır; tablolarda `type: "number"` sütunlar ve finans fonksiyonları bu
metinleri doğru ayrıştırır.

## Bileşenler

### Grafik türünü çalışma zamanında nasıl değiştiririm?

`handle.update({ chart: "line" })`. `update` kısmi yama uygular ve bileşeni yeniden çizer.

### 100.000 satırı tabloda gösterebilir miyim?

Evet, `height` verin; sanal kaydırma yalnızca görünür satırları çizer. Gruplama ve arama istemcide
çalışır; çok büyük veri için sunucu tarafı sayfalama önerilir ([REST API](#/rest-api)).

### Grafik kapsayıcı yeniden boyutlanınca güncelleniyor mu?

Evet, `ResizeObserver` ile. Gizli bir sekmede (`display: none`) ilk çizim ertelenir; görünür olunca
tamamlanır.

### PDF'te Türkçe karakterler görünüyor mu?

Evet; pdfmake ile gömülü Roboto yazı tipi kullanılır.

### Harita fayansları için internet gerekir mi?

Varsayılan fayanslar OpenStreetMap'ten gelir. Kapalı ağda `tiles` ile kendi sunucunuzu verin ya da
choropleth için `provider: "echarts"` kullanın (fayans gerektirmez).

### Kendi bileşenimi nasıl eklerim?

`Component` sınıfını genişletip `registerComponent(type, { schema, create })` ile kaydedin; Designer
onu şemasından otomatik tanır. Bkz. [Core Engine](#/core-engine).

## Güvenlik

### JSON tanımını son kullanıcı yazabilir mi?

Tanım şemayla doğrulanır, ifadeler sandbox'tadır, HTML temizlenir ve URL'ler denetlenir; yine de
tanımları sunucuda da doğrulayın ve beklemediğiniz anahtarları reddedin. Kimlik bilgileri hiçbir
zaman tanımda bulunmaz. Ayrıntı: [Güvenlik](#/security).

### CSP ile çalışır mı?

Evet; `unsafe-eval` gerekmez. Satır içi stiller için `setStyleNonce` ile nonce verin.

## Proje

### Yol haritası ve sürümler?

[Yol Haritası](#/roadmap) ve [Changelog](#/changelog) depodaki dosyalardan doğrudan yüklenir. İlk
yayın **0.1.0**'dır (12 fazın tamamı), **0.2.0** pivot tablo, TypeScript spec tipleri ve eklenti
rehberini ekler; sürüm notları [Sürüm Notları](#/release-notes) sayfasındadır. Semantic Versioning
uygulanır: JSON spec kırıcı değişikliği yalnızca major sürümde ve `migrate.js` geçişiyle gelir.

### Nasıl katkı verebilirim?

[Katkı](#/contributing) sayfasındaki adımları izleyin; `deno task ci` yeşil olmalı ve her özellik
testle gelmelidir.
