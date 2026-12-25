# Güvenlik Politikası

## Desteklenen Sürümler

| Sürüm | Destek                             |
| ----- | ---------------------------------- |
| 0.2.x | Güvenlik düzeltmeleri alır         |
| < 0.2 | Destek dışı (0.1.0 → 0.2.0 kırıcı değişiklik içermez) |

Yalnızca en son minor sürüm güvenlik düzeltmesi alır. Her sürümde `deno task audit` (OSV) ve
`tests/security/` paketi (XSS korpusu, ifade kaçışları, URL şemaları, prototip kirliliği, bozuk
girdi) çalıştırılır; başarısız testle sürüm yayınlanmaz.

## Güvenlik Açığı Bildirimi

Açığı herkese açık issue olarak bildirmeyin. Depo sahibine özel olarak ulaşın (GitHub Security
Advisories tercih edilir). 72 saat içinde yanıt hedeflenir.

## Tehdit Modeli

| Girdi                              | Güven düzeyi                              | Önlem                                                                                          |
| ---------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| JSON bileşen tanımı                | Geliştirici yazar, güvenilir kabul edilir | Yine de şema doğrulaması ve `__proto__`/`constructor`/`prototype` anahtarlarının reddi         |
| Veri kaynağından gelen satırlar    | Güvenilmez                                | Her zaman `textContent`; HTML kolonları beyaz liste temizleyicisinden geçer                    |
| Son kullanıcı filtre/arama girdisi | Güvenilmez                                | İfade motoruna değil, yapısal filtre nesnelerine dönüştürülür                                  |
| `{{ }}` ifadeleri                  | Geliştirici yazar                         | `eval`/`Function` yok; beyaz listeli fonksiyonlar; prototip erişimi yok                        |
| Harici URL'ler                     | Yapılandırma                              | Yalnızca `http`, `https` ve göreli yollar; `javascript:` ve `data:` (resim dışında) reddedilir |

## Kurallar

- API anahtarları ve token'lar JSON tanımına yazılmaz; `render` seçeneklerinde sağlayıcı fonksiyonla
  verilir.
- Kütüphane `unsafe-eval` gerektirmez ve CSP ile uyumludur.
- Vendor dosyaları SHA-256 özetleriyle kilitlenir (`vendor/MANIFEST.lock.json`); CI uyuşmazlıkta
  durur.
- SSRF: Kütüphane tarayıcıda çalışır; istekler kullanıcının tarayıcısından çıkar. Sunucu tarafı
  proxy kullanan uygulamalar kendi URL beyaz listelerini uygulamalıdır.
