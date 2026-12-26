# Barkod ve QR

`barcode` bileşeni tek boyutlu barkodları (Code128, Code39, EAN-13/8, UPC, ITF-14, MSI, Pharmacode,
Codabar) ve QR kodlarını ölçeklenebilir satır içi SVG olarak çizer. Kodlayıcılar (JsBarcode ve
qrcode-svg, ikisi de MIT) yalnızca ilk barkod çizildiğinde yüklenir; geçersiz bir değer (örneğin
sağlama rakamı yanlış bir EAN-13) boş bir alan yerine görünür bir hata kutusu ve `COMPONENT_FAILED`
hatası üretir.

## Örnek

```json live
{
  "type": "barcode",
  "title": "Sevkiyat etiketi",
  "value": "ABC-123",
  "format": "code128",
  "height": 60,
  "label": "Koli 1 / 3"
}
```

Değer üç yoldan gelir:

- `value`: Düz metin ya da `{{ }}` şablonu. Kapsamda `rows`, `totals`, `count`, `params` ve
  `filters` vardır: `"value": "ORD-{{ params.order }}"` ya da `"value": "{{ rows[0].no }}"`.
- `field`: İlk satırın bu alanı kodlanır; tipik kullanım rapor ya da kart içindeki tek kayıttır.
- Boş değer hatadır: bileşen sessizce boş bir çerçeve çizmez.

## Biçimler

| `format`     | Kodlama                      | Değer kuralı                                                                |
| ------------ | ---------------------------- | --------------------------------------------------------------------------- |
| `code128`    | Code 128 (otomatik alt küme) | Tüm ASCII; sevkiyat ve lojistik etiketleri için varsayılan                  |
| `code39`     | Code 39                      | Büyük harf, rakam, `- . $ / + %` ve boşluk                                  |
| `ean13`      | EAN-13                       | 12 rakam + sağlama ya da 13 rakam (sağlama doğrulanır)                      |
| `ean8`       | EAN-8                        | 7 rakam + sağlama ya da 8 rakam                                             |
| `upc`        | UPC-A                        | 11 rakam + sağlama ya da 12 rakam                                           |
| `itf14`      | ITF-14 (koli)                | 13 rakam + sağlama ya da 14 rakam                                           |
| `msi`        | MSI Plessey                  | Yalnızca rakam                                                              |
| `pharmacode` | Pharmacode                   | 3 – 131070 arası tam sayı                                                   |
| `codabar`    | Codabar                      | Rakamlar ve `- $ : / . +`; isteğe bağlı A–D başlangıç/bitiş                 |
| `qr`         | QR Code                      | Her metin (UTF-8); `errorCorrection` `L`/`M`/`Q`/`H` ile hata düzeltme payı |

Görünüm anahtarları: `width` (1D kodlarda çubuk genişliği px, QR'da modül boyutu), `height`
(yalnızca 1D), `displayValue` (metni çubukların altına yaz), `text` (değer yerine yazılacak metin),
`fontSize`, `margin` (sessiz bölge), `background`, `lineColor`, `label` (kodun altında açıklama,
şablon olabilir).

## Rapor içinde kullanım

Barkod bir rapor bölümü ya da dashboard widget'ı olabilir. Rapor satırlarından tek bir kaydı
kodlamak için `field` kullanın; şablonla sipariş numarası ve sayaç birleştirin:

```json live stack
{
  "type": "report",
  "title": "İrsaliye",
  "date": "2026-01-15",
  "data": [{ "no": "4006381333931", "musteri": "Acme" }],
  "components": [
    { "type": "text", "text": "Müşteri: {{ rows[0].musteri }}", "as": "h3" },
    { "type": "barcode", "field": "no", "format": "ean13", "sectionTitle": "Ürün barkodu" },
    {
      "type": "barcode",
      "value": "https://ornek.com/irsaliye/{{ rows[0].no }}",
      "format": "qr",
      "width": 3,
      "sectionTitle": "Doğrulama"
    }
  ]
}
```

## Dışa aktarma

`exportModel()` SVG'yi tuvale çizip `{ kind: "image", dataUrl }` döndürür; böylece rapor PDF, HTML,
DOCX ve PNG çıktılarında barkod görüntü olarak yer alır. Bileşenin kendi `handle.export()`
biçimleri:

| Biçim   | Dönüş                          |
| ------- | ------------------------------ |
| `png`   | `Blob` (`image/png`, 2× ölçek) |
| `svg`   | `Blob` (`image/svg+xml`)       |
| `value` | Kodlanan metin (`string`)      |

Diğer biçimler `EXPORT_FAILED` ile reddedilir. Ayrıntılar için [Export Engine](#/export-engine).

## Şema

```cv-schema barcode
```
