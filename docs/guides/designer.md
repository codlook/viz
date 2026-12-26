# Designer

`designer` bileşeni, teknik olmayan kullanıcıların rapor ve dashboard tasarlayabildiği görsel
editördür. Çıktısı, doğrudan `render()`'a verilen JSON'dur; ek çalışma zamanı yoktur. Bileşen
kütüphanesi, sürükle-bırak tuval, şema tabanlı özellik paneli, filtre/sıralama/sütun oluşturucular,
veri kaynağı seçimi, tema editörü, önizleme, JSON editörü ve içe/dışa aktarma içerir.

## Canlı örnek

```json live stack
{
  "type": "designer",
  "height": 640,
  "data": [
    { "bolge": "Ege", "kanal": "Web", "tarih": "2026-01-10", "tutar": 1200, "adet": 3 },
    { "bolge": "Marmara", "kanal": "Bayi", "tarih": "2026-01-18", "tutar": 2600, "adet": 5 },
    { "bolge": "Ege", "kanal": "Mağaza", "tarih": "2026-02-02", "tutar": 900, "adet": 2 },
    { "bolge": "Akdeniz", "kanal": "Web", "tarih": "2026-02-20", "tutar": 1500, "adet": 4 }
  ],
  "document": {
    "type": "report",
    "title": "Satış özeti",
    "components": [
      { "type": "text", "text": "Bu rapor {{ count }} kayıt üzerinden hazırlanmıştır." },
      {
        "type": "row",
        "components": [
          {
            "type": "stat",
            "label": "Toplam",
            "field": "tutar",
            "fn": "sum",
            "format": "currency"
          },
          {
            "type": "chart",
            "chart": "bar",
            "xField": "bolge",
            "yField": "tutar",
            "height": 180,
            "animation": false
          }
        ]
      },
      {
        "type": "table",
        "columns": [
          { "field": "bolge" },
          { "field": "tutar", "type": "number", "format": "currency" }
        ]
      }
    ]
  }
}
```

Soldaki paletten bir bileşeni tuvale sürükleyin ya da tıklayın; sağda özelliklerini düzenleyin;
üstten **Önizleme** ve **JSON** sekmelerine geçin.

## Arayüz

| Bölge                  | İçerik                                                                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Araç çubuğu            | **Yeni ▾** (şablonlar: boş rapor, özet raporu, boş dashboard, KPI panosu), **İçe aktar** (JSON dosyası), **Dışa aktar ▾** (JSON indir, veri hariç indir, panoya kopyala), Geri al / Yinele, Tasarım / Önizleme / JSON, tema seçimi, Sıfırla |
| Sol panel – Bileşenler | İçerik (başlık, metin, HTML), Veri (KPI, tablo), Grafikler (sütun, yatay çubuk, çizgi, alan, pasta, halka, dağılım, gösterge, huni, ısı haritası), Yerleşim (satır, sütun), Harita                                                          |
| Sol panel – Yapı       | Belge ağacı; tıklayınca seçer                                                                                                                                                                                                               |
| Sol panel – Veri       | Örnek veri yapıştırma (JSON/CSV) veya dosyadan yükleme; adlandırılmış veri kaynağı ekleme (REST/GraphQL/statik), test etme, silme                                                                                                           |
| Tuval                  | Rapor/bileşen belgelerinde kâğıt üzerinde blok ağacı; her yaprak gerçek `render()` ile çizilir. Bantlı raporlarda bant düzenleyici (aşağıda). Dashboard belgelerinde dashboard'un kendi düzenleme modu                                      |
| Özellikler             | Seçili düğümün şemasından üretilen gruplu form: Genel, Veri, Görünüm, Davranış, Yerleşim, Gelişmiş                                                                                                                                          |
| Durum çubuğu           | Şema geçerliliği ve seçim yolu (`$.components.1`)                                                                                                                                                                                           |

## Bant düzenleyici

Araç çubuğundaki **Bantlar** düğmesi rapora başlangıç bant düzeni ekler (başlık, sütun başlıkları,
detay, sayfa numarası, toplam) ya da mevcut düzeni kaldırır; **Yeni ▾ › Bantlı liste** şablonu da
aynı düzeni gruplu kurar. Tuval, kâğıdı mm cetveliyle bant bant çizer:

- **Öğe ekle** çubuğu (Etiket, Alan, Çizgi, Kutu, Resim, Bileşen, Barkod) seçili banda öğe ekler;
  bant alanına çift tıklamak o noktaya etiket koyar; kütüphaneden sürüklenen grafik/KPI/tablo bant
  üzerine bırakılınca `component` öğesi olur.
- Öğeler sürüklenir (başka banda da taşınabilir), sağ alt köşeden boyutlanır, 1 mm ızgaraya oturur;
  ok tuşları 1 mm (Shift ile 5 mm) kaydırır, `Delete` siler, `Esc` bandı seçer.
- Bant alt kenarı yüksekliği değiştirir; eksik bantlar "+ Sayfa başlığı" gibi düğmelerle eklenir;
  **+ Grup** ilk boyut alanına göre grup başlığı/altlığı açar, bant etiketindeki ✕ kaldırır.
- Özellik paneli öğe türüne göre alanları gösterir: metin/alan/ifade/biçim, konum (mm), yazı tipi,
  hizalama, renkler, kenarlık, `when` koşulu; bantlar için yükseklik, arka plan, sayfa sonu,
  "bölünmesin", yineleme; gruplar için alan, sıralama, tarih birimi.
- **Önizleme** sekmesi gerçek sayfalamayı (`cv-rb-page`) gösterir; dışa aktarma aynı düzeni
  kullanır.

## Özellik paneli

Form, bileşenin JSON şemasından üretilir; bu yüzden yeni bir bileşen kaydettiğinizde Designer onu
otomatik tanır. Kontroller: metin, sayı, onay kutusu, seçim, **alan seçici** (örnek veriden
çıkarılan alanlar; sayısal alanlar ölçü olarak işaretlenir), çoklu alan seçimi, ifade, biçim
(datalist), renk, etiket listesi, JSON, **liste editörü** (sütunlar, seriler, eşikler, katmanlar),
**filtre oluşturucu** (alan / operatör / değer satırları, 19 operatör), **sıralama oluşturucu**,
**veri kaynağı seçici**, tema alanları.

## Belge türleri

| `document.type`            | Tuval                                              | Çocuklar                                                                                                            |
| -------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `report`                   | Kâğıt + blok ağacı; `bands` varsa bant düzenleyici | `components[]`; `sectionTitle`, `pageBreak` özellik panelinde; `bands` yolu (`$.bands.detail.items.0`) seçilebilir  |
| `dashboard`                | Dashboard düzenleme modu                           | `widgets[]` (`pages[]` ile sayfalar); palete bırakılan bileşen otomatik widget'a sarılır (`id`, `x`, `y`, `w`, `h`) |
| diğer (ör. `row`, `chart`) | Tek bileşen                                        | Varsa `components[]`                                                                                                |

## Klavye

`Ctrl+Z` / `Ctrl+Y` geri al/yinele, `Delete` seçileni sil, `Ctrl+D` çoğalt, `Esc` seçimi kaldır,
`Ctrl+Enter` JSON editöründe uygula. Blok başlığındaki ↑ ↓ ⧉ ✕ düğmeleri taşır, çoğaltır, siler.
Bant öğelerinde ok tuşları 1 mm (Shift: 5 mm) kaydırır.

## JSON editörü ve doğrulama

**JSON** sekmesi belgeyi düzenlenebilir metin olarak gösterir; **Uygula** temel şema + bileşen
şemasına karşı doğrular, geçersiz belge reddedilir ve hata satırı gösterilir. Belge her değişiklikte
doğrulanır; durum çubuğu "Geçerli spec" ya da ilk hatayı yazar.

## Spec

| Anahtar         | Açıklama                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------- |
| `document`      | Başlangıç belgesi (herhangi bir bileşen tanımı)                                              |
| `kind`          | `report`, `dashboard`, `component` (varsayılan: belgeden)                                    |
| `mode`          | `design`, `preview`, `json`                                                                  |
| `height`        | px ya da `"100%"`                                                                            |
| `data`          | Örnek veri; dışa aktarılan JSON'a yazılır, "veri hariç" seçeneğiyle atlanır                  |
| `storage`       | `{ key, mode }` taslak kaydı (`localStorage`/`sessionStorage`); **Sıfırla** başlangıca döner |
| `library`       | `{ include, exclude }` ile palet kısıtlama                                                   |
| `panels`        | `{ palette, outline, data, properties }` panellerini gizle                                   |
| `sampleLimit`   | Uzak kaynaktan alan çıkarımı için satır sınırı (500)                                         |
| `renderOptions` | Tuvaldeki yapraklara geçirilen `render` seçenekleri                                          |

## API ve olaylar

```js
const d = render("#designer", { type: "designer", document }, { theme: "light" });
const inst = d.instance;
inst.getDocument(); // güncel belge (JSON'a hazır)
inst.setDocument(doc, { label: "Yükle" });
inst.select(["components", 1]);
inst.addComponent("chart-bar", [], 0); // kütüphane girişi ya da spec
inst.undo();
inst.redo();
inst.setMode("preview");
inst.applyTemplate("kpi-dashboard");
inst.importJson(text);
inst.loadSample(rows);
await d.export("json", { includeData: false });

d.on("change", (e) => console.log(e.label, e.document));
d.on("select", (e) => console.log(e.path, e.node));
d.on("mode", (e) => console.log(e.mode));
```

Designer çıktısında kimlik bilgisi bulunmaz: veri kaynağı formu yalnızca sağlayıcı **adını** yazar.

## Sınırlar

- Blok sürüklemesi pointer tabanlıdır; klavyeyle sıralama ↑/↓ düğmeleriyle yapılır.
- Rapor sayfa geometrisi (kenar boşlukları, sayfa sonları) yalnızca Önizleme'de görünür.
- Dashboard sayfası ekleme/silme JSON sekmesinden yapılır.
- `or`/`not` filtre grupları ve bazı iç içe nesneler JSON alanı olarak düzenlenir.

## Şema

```cv-schema designer
```
