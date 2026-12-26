# PHASE 9 – Designer

Tarih: 26.12.2026 · Durum: tamamlandı · Önceki faz: [PHASE-08.md](PHASE-08.md)

## 1. Yapılan işler

`designer` bileşeni (`src/designer/`): sürükle-bırak ile rapor/dashboard/bileşen tasarlayan, çıktısı
doğrudan `render()` ile çalıştırılan JSON olan görsel editör. Kütüphanenin kendi altyapısıyla
yazıldı; ek bağımlılık yok. Diğer bileşenlere yalnızca registry üzerinden (`render`,
`peekComponent/resolveComponent`, şemalar) erişir.

| Dosya                   | Görev                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model.js`              | **Saf, değişmez belge modeli**: yol (path) tabanlı adresleme, `getNode/updateAt/setNode/patchNode`, `insertNode/removeNode/moveNode/duplicateNode`, `walk`, tür çözümü (bileşen / widget / sayfa), kapsayıcı anahtarları (`components`, `widgets`, `pages`), dashboard'a bırakılan bileşenin otomatik widget'a sarılması (rapora bırakılan widget'ın açılması), benzersiz id üretimi, etiketler                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `history.js`            | Geri al / yinele yığını; aynı etiketli art arda düzenlemeler (yazı yazma) 800 ms içinde tek adımda birleşir, `coalesce:false` ile kapatılabilir, sınır 100 adım                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `forms.js`              | **Şema → form**: bileşen JSON şemasından gruplu alan tanımlayıcıları (Genel / Veri / Görünüm / Davranış / Yerleşim / Gelişmiş), Türkçe etiket ve kontrol ipuçları (alan seçici, ifade, biçim, renk, etiket listesi, JSON, liste editörü), iç içe nesnelerin düzleştirilmesi (`page.size`, `company.name`), widget / sayfa / rapor bölümü alanları, tema editörü alanları, giriş → değer dönüşümü (`coerceInput`, varsayılan değer silinir), **filtre oluşturucu** (`toFilterRows/fromFilterRows`, 19 operatör, `and` listesi; `or/not` grupları korunur) ve **sıralama oluşturucu**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `library.js`            | Bileşen kütüphanesi (metin, başlık, HTML, KPI, tablo, 10 grafik türü, satır/sütun, harita) – her giriş örnek verinin çıkarılan alanlarından anlamlı bir başlangıç spec'i üretir; 4 başlangıç şablonu (boş rapor, özet raporu, boş dashboard, KPI panosu)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `data.js`               | Alan çıkarımı (`inferFields`: sayı/metin/tarih/boolean, ölçü ayrımı, "007" gibi kodlar metin kalır), yapıştırılan JSON / sarmalanmış JSON / CSV içe aktarma (`rowsFromText`, sayısal sütun dönüştürme)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `component.js`          | UI: araç çubuğu (Yeni ▾ şablonlar, İçe aktar, Dışa aktar ▾ JSON indir / veri hariç / panoya kopyala, Geri al, Yinele, Tasarım / Önizleme / JSON, tema seçimi, Sıfırla), sol panel (Bileşenler paleti, Yapı ağacı, Veri: örnek veri yükleme + adlandırılmış kaynak yönetimi ve test), **tasarım tuvali** (rapor: kağıt + blok ağacı, her yaprak gerçek `render()` ile çizilir ve düğüm kimliği değişmediği sürece önbellekten yeniden kullanılır; bırakma bölgeleri; sürükle-taşı; ↑ ↓ ⧉ ✕ eylemleri; dashboard: dashboard bileşeninin kendi düzenleme modu tuval olarak kullanılır, `layout` olayı belgeye geri yazılır, widget tıklaması seçer, palet bırakma yeni widget ekler), sağ panel (seçili düğüme göre şema tabanlı özellik formu, kırıntı yolu, filtre/sıralama/sütun/seri/veri kaynağı editörleri), JSON editörü (Uygula ile şema doğrulaması; geçersiz belge reddedilir), önizleme modu (gerçek render), durum çubuğu (geçerlilik, seçim), klavye (Ctrl+Z / Y, Delete, Ctrl+D, Esc), `localStorage`/`sessionStorage` taslak kaydı, `change/select/mode` olayları, `export("json" |
| `schema.js`, `index.js` | Spec şeması (`document`, `kind`, `mode`, `height`, `storage`, `library`, `panels`, `sampleLimit`, `renderOptions`) ve registry tanımı; `src/index.js` içinde `designer` tembel kayıt                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Çekirdek: `parseCsv` `src/core/data/csv.js`'e taşındı (REST adaptörü aynı fonksiyonu yeniden dışa
aktarır), böylece designer datasource modülüne bağımlı değil.

Güvenlik/kalite ilkeleri: belge düzenlemeleri `isSafeKey` denetiminden geçer (prototype kirliliği
yolla bile mümkün değil); JSON uygulamada `BASE_SCHEMA` + bileşen şeması doğrulanır; kimlik
bilgileri designer'dan JSON'a yazılamaz (veri kaynağı formu `auth` sağlayıcılarını render
seçeneklerine bırakır); hiçbir hata sessizce yutulmaz (yaprak render hataları blokta ve durum
çubuğunda görünür, `onError` ile raporlanır).

## 2. Değişen / eklenen dosyalar

| Dosya                                                                                                                               | Değişiklik                      |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `src/designer/{model,history,forms,library,data,component,schema,index}.js`                                                         | **yeni**                        |
| `src/core/data/csv.js` (**yeni**), `src/core/data/index.js`, `src/datasource/http.js`                                               | `parseCsv` çekirdeğe taşındı    |
| `src/index.js`                                                                                                                      | `designer` tembel bileşen kaydı |
| `tests/designer/{model,forms}.test.js` (11 test), `tests/designer/designer.browser.test.js` (4 tarayıcı testi), `tests/manifest.js` | **yeni**                        |
| `examples/designer.html`, `benchmarks/designer.html`                                                                                | **yeni**                        |
| `ARCHITECTURE.md`, `ROADMAP.md`, `CHANGELOG.md`, `README.md`, `reports/PHASE-09.md`                                                 | güncellendi                     |

## 3. Test sonuçları

```
deno task ci   → fmt:check ✓, lint ✓, check ✓, test: 163 passed | 0 failed | 39 ignored (tarayıcı), vendor:verify ✓
tarayıcı       → http://localhost:4173/tests/  202 passed, 0 failed, 202 total
```

Birim: model (tür/anahtar/gezinme, değişmez güncelleme ve yapısal paylaşım, ekle/sil/taşı/çoğalt
dahil aynı listede ileri taşıma ve iç içe kapsayıcıya taşıma, dashboard sarma/açma, benzersiz id),
geçmiş (birleştirme, sınır, redo temizleme), veri (alan çıkarımı, CSV/JSON içe aktarma), form
(grafik/tablo/rapor/dashboard şemalarından tanımlayıcılar, grup/widget/bölüm alanları, giriş
dönüşümleri, filtre ve sıralama çevrimleri), kütüphane (her giriş ve şablon `prepareSpecSync`'ten
geçer).

Tarayıcı: rapor tuvali (5 blok, grafik yaprağı gerçek render), palet tıklaması, özellik düzenleme →
belge (yazı birleştirme), alan seçici, geri al/yinele, export; **gerçek pointer sürüklemesi** palet
→ satır içi bırakma bölgesi, blok taşıma, kendi içine bırakma reddi, çoğalt/sil; dashboard tuvali
(düzenleme modu, widget seçimi, `w` ve grafik türü değişimi, `layout` olayının belgeye yazılması
tuval korunarak, palet ile widget ekleme), JSON modu (uygula, bozuk JSON ve şema dışı JSON reddi),
önizleme, şablon; filtre/sıralama/sütun editörleri, adlandırılmış kaynak seçimi ve alanları, örnek
veri yükleme, localStorage taslak geri yükleme + Sıfırla, Delete/Ctrl+Z.

## 4. Performans (ölçülmüş, `benchmarks/designer.html`, görünür sekme, 3 tekrar medyanı)

| Senaryo                                                                   | Boyut                 |    Süre |
| ------------------------------------------------------------------------- | --------------------- | ------: |
| `insertNode` ardışık                                                      | 500 düğüm             |  3,7 ms |
| `moveNode` + `patchNode`                                                  | 500 düğümde 200 işlem | 11,1 ms |
| Geçmiş push / undo / redo                                                 | 300 adım × 500 düğüm  |  4,6 ms |
| `formForNode` (grafik + tablo şeması)                                     | 200 çağrı             |  9,5 ms |
| Designer render → tüm yapraklar hazır (1.000 satır örnek)                 | 12 bileşen            |  208 ms |
|                                                                           | 36 bileşen            |  417 ms |
| Özellik değişimi → tuval yenileme (önbellekli yapraklar, 1 düğüm değişti) | 36 bileşen            |   75 ms |
| JSON uygula (doğrulama + dashboard tuvali)                                | 60 widget             |  245 ms |

Kaynak boyutu: `designer` modülü yalnızca kullanılınca yüklenir (`deno task size` çıktısında ayrı
satır).

## 5. Eksikler / bilinen sınırlar

- Blok sürüklemesi pointer olaylarıyla çalışır; klavye ile yeniden sıralama ↑/↓ düğmeleriyle yapılır
  (sürükleme klavyeden yok).
- Rapor tuvali her yaprağı ayrı `render()` ile çizer: rapor sayfa geometrisi (A4 kenar boşlukları,
  sayfa sonları) yalnızca Önizleme modunda görünür.
- Dashboard'da yeni sayfa ekleme/silme UI'si yok (JSON editöründen yapılır); widget şablonları
  (`templates/with`) tuvalde çözülür ama özellik panelinde ham JSON olarak düzenlenmez (gizli).
- Özellik paneli şema türüne göre genel kontroller üretir; `or/not` filtre grupları ve bazı iç içe
  nesneler (eksen ayarları, detay satırı) JSON alanı olarak düzenlenir.
- Tema editörü renk/yazı/palet alanlarını kapsar; tam tema galerisi ve tema kaydetme PHASE 10'da
  dokümantasyon portalıyla birlikte ele alınacak.
- Uzak kaynaklardan alan çıkarımı ilk 500 satırla sınırlıdır (`sampleLimit`).

## 6. Sonraki faz: PHASE 10 – Documentation

Codlook Chart bileşenleriyle inşa edilen statik geliştirici portalı, canlı playground (designer + JSON
editörü), 29 dokümantasyon sayfası, API referansı, örnek galerisi.
