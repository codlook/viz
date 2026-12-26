# Güvenlik

Codlook Chart, güvenilmeyen veri ve kısmen güvenilen JSON tanımlarıyla çalışmak üzere tasarlandı. Bu
sayfa tehdit modelini, savunmaları ve entegrasyon sırasında sizin sorumluluğunuzda kalan noktaları
anlatır. Aşağıdaki politika deponun `SECURITY.md` dosyasından doğrudan yüklenir.

```cc-include ../../SECURITY.md
```

## Savunmalar ayrıntılı

### Kod çalıştırma yok

`{{ }}` şablonları ve `expr` alanları kendi tokenizer/parser/evaluator üçlüsüyle çalışır. `eval`,
`new Function`, `with` ve dinamik `import()` kullanılmaz; kütüphane `unsafe-eval` olmadan sıkı CSP
altında çalışır. İfade kapsamı yalnızca satır alanları, `rows`, `totals`, `filters`, `params`,
`theme` ve beyaz listedeki fonksiyonlardır. Üye erişimi `safeGet` üzerinden yapılır; `__proto__`,
`constructor`, `prototype` anahtarları ve prototip zinciri okunamaz.

```js
evaluate("constructor.constructor('return 1')()", {}); // EXPRESSION_RUNTIME: unsafe key
```

### Prototip kirliliği

`prepareSpecSync`, tanımı ve iç içe tüm nesneleri `assertNoPollution` ile tarar; tehlikeli anahtar
görülürse `UNSAFE_KEY` fırlatır. Bileşen güncellemeleri ve Designer düzenlemeleri `isSafeKey`
denetiminden geçer; yol tabanlı güncellemeler bile tehlikeli anahtar üretemez.

### HTML ve XSS

- Tüm veri değerleri `textContent` ile yazılır; `innerHTML` kullanan tek yer `html` bileşeni ve HTML
  sütunlarıdır, onlar da `sanitizeHtml`/`sanitizeToFragment` beyaz listesinden geçer: izinli
  etiketler ve öznitelikler dışında her şey atılır, `on*` öznitelikleri silinir, `href`/`src`
  yalnızca `http(s)`, `mailto`, `tel`, göreli ve (isteğe bağlı) `data:image` kabul eder.
- Bu portalın markdown işleyicisi de HTML'i yorumlamaz: ham HTML metin olarak görünür.

### URL'ler

`isSafeUrl` ve `assertRequestUrl`: veri kaynağı URL'leri `http(s)`/`ws(s)` ile sınırlıdır;
`javascript:`, `file:`, `data:` (resim dışında) reddedilir (`UNSAFE_URL`). Göreli yollar `baseUrl`'e
çözülür.

### Kimlik bilgileri

JSON tanımı sunucudan gelebilir, dışa aktarılabilir, `localStorage`'a yazılabilir; bu yüzden
**içinde sır olamaz**. Kimlik sağlayıcıları `render(..., { auth })` ile verilir, spec yalnızca
sağlayıcı adını taşır. Adaptör, spec içinde `token`, `key`, `password` alanı görürse isteği
göndermeden `SCHEMA_INVALID` ile durur.

### Vendor bütünlüğü

Üçüncü parti kütüphaneler `vendor/` altında, `MANIFEST.lock.json` içindeki SHA-256 özetleriyle
kilitlidir; `deno task vendor:verify` CI'da çalışır ve uyuşmazlıkta durur. CDN'den yüklenen tek
dosya yoktur.

## Sizin sorumluluğunuzda

| Konu                    | Öneri                                                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Tanımların kaynağı      | Kullanıcıların yazdığı JSON'u sunucuda da `validate()` ile doğrulayın ve yalnızca beklediğiniz anahtarlara izin verin             |
| API yetkilendirme       | Kütüphane tarayıcıdan istek atar; yetki denetimi sunucudadır. Satır düzeyi güvenlik, sunucu tarafı filtreyle sağlanmalıdır        |
| SSRF                    | Sunucu tarafı proxy kullanıyorsanız hedef URL beyaz listesi uygulayın                                                             |
| CSP                     | `script-src 'self'`, `style-src 'self' 'nonce-…'` (+ `setStyleNonce`), `connect-src` API alanlarınız, `img-src` fayans sunucuları |
| Dışa aktarılan dosyalar | PDF/Excel içerikleri veriyi olduğu gibi taşır; indirme yetkisi uygulamanızın kararıdır                                            |
| Designer taslakları     | `storage` ile `localStorage`'a yazılır; paylaşılan cihazlarda `mode: "session"` ya da `"none"` seçin                              |

## Güvenlik testleri

`tests/security/` paketi şunları kapsar:

- **XSS korpusu** (`xss.browser.test.js`): 43 yük (olay nitelikleri, `javascript:`/`data:text/html`
  URL'leri, SVG/MathML, `srcdoc`, `<base>`/`<meta>`, bölünmüş etiketler, şablon kaçışları) bir
  canary ile çalıştırılır; sanitizer, `text`/`html`/`stat`/`table`, grafik tooltip'i, rapor DOM ve
  HTML export'u, dashboard filtre/başlıkları üzerinden geçirilir. Sonuç DOM olarak değerlendirilir
  (tehlikeli etiket/nitelik yok, canary 0 kez).
- **İfadeler** (`expressions.test.js`): JavaScript yapıları ayrıştırma hatası ya da bilinmeyen
  fonksiyon; prototip zinciri ve global aramalar `null`; 20.000 parantez ve 5.000 terimlik zincir
  `EXPRESSION_SYNTAX` ile sınırlanır (`RangeError` yok).
- **URL'ler** (`urls.test.js`): tüm tehlikeli şemalar, `svg+xml` dâhil veri URL'leri,
  `blob:`/`about:`.
- **Prototip kirliliği** (`pollution.test.js`): `__proto__`/`constructor`/`prototype` anahtarları
  spec'te, veride, `compute`/`group`/`aggregate` çıktılarında; canary ile doğrulanır.
- **Bozuk girdi** (`malformed.test.js`): `null`, dizi, BOM, yanlış tipler, bilinmeyen sürüm, derin
  iç içe yapı; girdi değiştirilmez.
- **Bağımlılıklar**: `deno task audit` vendor paketlerini OSV veritabanına sorar (PHASE 11 koşusu: 7
  paket, bilinen açık yok).

PHASE 11'de bu testlerin bulduğu ve kapatılan açıklar: grafik tooltip'lerinde kaçışsız veri adı,
`data:image/svg+xml` kabulü, tam sayı olmayan `version`, derin ifade `RangeError`'u, `aggregate`
çıktısında kirli anahtar. Açık bildirimi için yukarıdaki politikayı izleyin.
