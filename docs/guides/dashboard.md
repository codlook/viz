# Dashboard

`dashboard` bileşeni, bileşenleri ızgara üzerinde konumlandırır: sürükle-bırak ve yeniden
boyutlandırma ile düzenleme, global filtre çubuğu, grafik/harita tıklamasıyla çapraz filtre,
sayfalar, bileşen şablonları, periyodik yenileme, yerleşimin `localStorage`'a kaydı ve duyarlı sütun
daralması.

```json live stack
{
  "type": "dashboard",
  "title": "Satış panosu",
  "columns": 12,
  "rowHeight": 44,
  "data": [
    { "ay": "Oca", "bolge": "Ege", "satis": 120, "tahsilat": 90 },
    { "ay": "Oca", "bolge": "Marmara", "satis": 200, "tahsilat": 150 },
    { "ay": "Şub", "bolge": "Ege", "satis": 135, "tahsilat": 110 },
    { "ay": "Şub", "bolge": "Marmara", "satis": 220, "tahsilat": 190 },
    { "ay": "Mar", "bolge": "Ege", "satis": 150, "tahsilat": 140 },
    { "ay": "Mar", "bolge": "Marmara", "satis": 260, "tahsilat": 210 }
  ],
  "filters": [
    { "field": "bolge", "label": "Bölge", "type": "select" },
    { "field": "satis", "label": "Min. satış", "type": "number", "op": "gte" }
  ],
  "widgets": [
    {
      "id": "k1",
      "x": 0,
      "y": 0,
      "w": 4,
      "h": 2,
      "component": {
        "type": "stat",
        "label": "Satış",
        "field": "satis",
        "fn": "sum",
        "format": "currency"
      }
    },
    {
      "id": "k2",
      "x": 4,
      "y": 0,
      "w": 4,
      "h": 2,
      "component": {
        "type": "stat",
        "label": "Tahsilat",
        "field": "tahsilat",
        "fn": "sum",
        "format": "currency"
      }
    },
    {
      "id": "k3",
      "x": 8,
      "y": 0,
      "w": 4,
      "h": 2,
      "component": {
        "type": "stat",
        "label": "Tahsilat oranı",
        "expr": "sum(rows, 'tahsilat') / sum(rows, 'satis')",
        "format": "percent"
      }
    },
    {
      "id": "c1",
      "x": 0,
      "y": 2,
      "w": 7,
      "h": 5,
      "title": "Aylık",
      "component": {
        "type": "chart",
        "chart": "bar",
        "xField": "ay",
        "yFields": ["satis", "tahsilat"],
        "aggregate": "sum",
        "animation": false
      }
    },
    {
      "id": "c2",
      "x": 7,
      "y": 2,
      "w": 5,
      "h": 5,
      "title": "Bölge (tıklayın)",
      "component": {
        "type": "chart",
        "chart": "donut",
        "groupBy": "bolge",
        "aggregates": [{ "field": "satis", "fn": "sum", "as": "satis" }],
        "nameField": "bolge",
        "valueField": "satis",
        "animation": false
      }
    }
  ]
}
```

Araç çubuğundan **Düzenle**'ye basın: bileşenleri sürükleyin, köşeden boyutlandırın, **Kaydet**
yerleşimi saklar. Halka grafikte bir dilime tıklamak bölge filtresini açar/kapatır.

## Yerleşim

| Anahtar                       | Açıklama                                                                                                                                                                                                                                              |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `columns`, `rowHeight`, `gap` | Izgara: sütun sayısı (varsayılan 12), satır yüksekliği (px), boşluk                                                                                                                                                                                   |
| `breakpoints`                 | `{ "768": 4, "1024": 8 }` gibi genişlik → sütun eşlemesi; dar ekranda yerleşim okuma sırasına göre yeniden akar                                                                                                                                       |
| `compact`                     | Yerçekimi: boşluklar yukarı doğru kapanır (varsayılan `true`)                                                                                                                                                                                         |
| `editable`                    | Düzenleme modu açık başlar                                                                                                                                                                                                                            |
| `widgets[]`                   | `id`, `x`, `y`, `w`, `h`, `minW`, `minH`, `maxW`, `maxH`, `static` (taşınamaz), `title`, `subtitle`, `card` (kart çerçevesi), `menu`, `visible` (ifade), `applyFilters` (`false` ile global filtrelerden muaf), `component` ya da `template` + `with` |
| `pages[]`                     | `{ id, title, widgets }`; `page` başlangıç sayfası; sekmeler araç çubuğunda                                                                                                                                                                           |

## Global filtreler

`filters` dizisi filtre çubuğunu kurar; her filtre bir alanı hedefler ve varsayılan olarak tüm
bileşenlere uygulanır.

| Anahtar                                         | Açıklama                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| `field`, `label`, `type`                        | `select`, `multiselect`, `text`, `number`, `date`, `daterange`   |
| `options`, `optionsFrom`                        | Sabit seçenekler ya da veriden tekil değerler (varsayılan)       |
| `default`, `placeholder`, `allowEmpty`, `width` | Görünüm ve başlangıç                                             |
| `op`                                            | Karşılaştırma operatörü (`eq`, `gte`, `contains`, `between`…)    |
| `presets`                                       | Tarih aralığı kısayolları (bu ay, geçen ay, yıl başından bugüne) |
| `apply`                                         | `"change"` (anında) ya da `"button"` (Uygula düğmesi)            |

Dışarıdan `handle.setFilters({ bolge: "Ege" })` ile de ayarlanır; `filters` olayı her değişimde
yayımlanır. `filterBar: { position: "none" }` çubuğu gizleyip yalnızca programatik filtre bırakır.

## Çapraz filtre

`crossFilter` (varsayılan `true`) etkinken grafik dilimi/çubuğu ya da harita özelliği tıklandığında
tıklanan alan için bir dashboard filtresi eklenir; aynı değere yeniden tıklamak kaldırır. Filtre
çubuğunda chip olarak görünür. Bir bileşeni muaf tutmak için `applyFilters: false`.

## Şablonlar

Tekrarlayan widget'ları `templates` altında tanımlayın: bir şablon widget alanlarını (`w`, `h`,
`title`…) ve `component`'i taşır; `{{ tpl.* }}` yer tutucuları `with` ile doldurulur, widget'ta
verilen alanlar şablonu geçersiz kılar.

```json live
{
  "type": "dashboard",
  "columns": 6,
  "rowHeight": 40,
  "toolbar": false,
  "data": [{ "satis": 120, "tahsilat": 90 }, { "satis": 80, "tahsilat": 85 }],
  "templates": {
    "kpi": {
      "w": 3,
      "h": 2,
      "component": {
        "type": "stat",
        "field": "{{ tpl.field }}",
        "fn": "sum",
        "label": "{{ tpl.label }}",
        "format": "currency"
      }
    }
  },
  "widgets": [
    {
      "id": "a",
      "x": 0,
      "y": 0,
      "template": "kpi",
      "with": { "field": "satis", "label": "Satış" }
    },
    {
      "id": "b",
      "x": 3,
      "y": 0,
      "template": "kpi",
      "with": { "field": "tahsilat", "label": "Tahsilat" }
    }
  ]
}
```

## Veri paylaşımı ve yenileme

- `inheritData: true` (varsayılan) ile panonun `data`/`datasource`'u bileşenlere akar; `datasources`
  haritasındaki adlandırılmış kaynaklar bileşenlerde `datasource: "ad"` ile seçilir ve aynı istek
  paylaşılır.
- `refresh: 30000` her 30 saniyede tüm kaynakları yeniden çeker; WebSocket kaynakları canlı akar.
- Araç çubuğu: `edit`, `refresh`, `save`, `reset`, `export` (JSON), `fullscreen` düğmeleri tek tek
  kapatılabilir.

## Kalıcılık

`storage: { key: "satis-panosu", mode: "local" | "session" | "none" }` kullanıcı yerleşimini saklar;
**Sıfırla** tanımdaki yerleşime döner. Saklanan yalnızca konum/boyuttur; bileşen tanımları her zaman
JSON'dan gelir.

## Olaylar

| Olay      | Yük                                                                                 |
| --------- | ----------------------------------------------------------------------------------- |
| `layout`  | `{ id, page, layout: [{ id, x, y, w, h }], reason: "move" \| "resize" \| "reset" }` |
| `page`    | `{ page }`                                                                          |
| `filters` | Güncel filtre değerleri                                                             |
| `select`  | Çapraz filtre değişimi                                                              |
| `edit`    | Düzenleme modu açıldı/kapandı                                                       |
| `refresh` | Yenileme tetiklendi                                                                 |

Dashboard, [Designer](#/designer) tuvalinin de temelidir: tasarımcı, düzenleme modunu açıp `layout`
olayını belgeye yazar.

## Performans

12/24/48 bileşenli panolar (KPI + grafik karışımı, 10.000 paylaşımlı satır) 160/305/588 ms'de hazır;
filtre değişiminde 24 bileşen 353 ms'de yeniden hesaplanır (`benchmarks/dashboard.html`). Ayrıntı:
[Performans](#/performance).

## Şema

```cc-schema dashboard
```
