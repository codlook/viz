# Eklentiler

Codlook Chart'ın her genişleme noktası bir kayıt (register) fonksiyonudur; çekirdek bileşenler, veri
kaynakları ve finans fonksiyonları da aynı kapılardan geçer. Eklenti ayrı bir paket olabilir:
`codlook-chart`'ı içe aktarır, kayıt fonksiyonlarını çağırır, başka hiçbir şeye dokunmaz. Spec'ler
yalnızca ad taşır; kod asla JSON içinde yer almaz.

| Nokta            | Fonksiyon                             | Ne eklenir                                                 |
| ---------------- | ------------------------------------- | ---------------------------------------------------------- |
| Bileşen          | `registerComponent(type, definition)` | Yeni `type`: şema + `create(ctx, spec)`                    |
| Tembel bileşen   | `registerLazyComponent(type, loader)` | İlk kullanımda `import()` ile yüklenen bileşen             |
| Veri kaynağı     | `registerDataSource(type, adapter)`   | `fetch(request)` (+ `subscribe`) ile yeni kaynak türü      |
| İfade fonksiyonu | `registerFunction(name, fn)`          | `{{ }}` şablonları ve filtrelerde kullanılabilen fonksiyon |
| Toplayıcı        | `registerAggregator(name, fn)`        | `aggregates`, `stat.fn`, pivot ölçüleri için yeni `fn`     |
| Tema             | `registerTheme(name, theme)`          | `"theme": "ad"` ile seçilebilen tema                       |
| Geçiş            | `registerMigration(fromVersion, fn)`  | Spec sürümü yükseltme adımı                                |
| Önbellek         | `registerCacheClearer(fn)`            | `clearCaches()` çağrısında temizlenecek kendi önbelleğiniz |

Tüm fonksiyonlar `codlook-chart` giriş noktasından (`src/index.js`) dışa aktarılır.

## Özel bileşen

Bir bileşen, `Component` sınıfını genişletir. Veri hattı (filtre, sıralama, gruplama, toplamlar)
taban sınıfta çalışır; alt sınıf `renderContent(result)` içinde `this.body`'ye çizer.
`exportModel()` döndürürseniz bileşen raporlarda PDF/Excel/HTML'e de aktarılır.

```js
import { Component, el, registerComponent } from "./codlook-chart/src/index.js";

class ProgressComponent extends Component {
  static type = "progress";
  renderContent(result) {
    const field = String(this.spec.field);
    const max = Number(this.spec.max ?? 100);
    const value = result.rows.reduce((acc, r) => acc + Number(r[field] ?? 0), 0);
    const pct = Math.max(0, Math.min(100, (value / max) * 100));
    this.body?.append(
      el("div", {
        class: "cc-progress",
        attrs: { role: "progressbar", "aria-valuenow": String(pct) },
        children: [
          el("div", { class: "cc-progress-bar", style: { width: `${pct}%` } }),
          el("span", { text: `${pct.toFixed(0)} %` }),
        ],
      }),
    );
  }
  exportModel() {
    return { kind: "text", text: this.body?.textContent ?? "" };
  }
}

registerComponent("progress", {
  schema: {
    type: "object",
    required: ["field"],
    properties: { type: { const: "progress" }, field: { type: "string" }, max: { type: "number" } },
  },
  create: (ctx, spec) => new ProgressComponent(ctx, spec),
  description: "Toplamı hedefe oranlayan ilerleme çubuğu.",
});
```

Şema, taban şemadan sonra doğrulanır; bilinmeyen anahtarlar Designer'ın özellik panelinde JSON
olarak görünür. Bileşen `this.ctx.scope` (filtreler, parametreler), `this.ctx.locale`,
`this.ctx.theme` ve `this.ctx.events` üzerinden bağlama erişir; olay yayınlamak için
`this.ctx.events.emit("ad", yük)` kullanın.

## Özel veri kaynağı

```js
import { registerDataSource } from "./codlook-chart/src/index.js";

registerDataSource("indexeddb", {
  schema: { type: "object", required: ["store"], properties: { store: { type: "string" } } },
  async fetch({ spec, scope, signal }) {
    const rows = await readStore(String(spec.store), { signal }); // kendi kodunuz
    return { rows, total: rows.length };
  },
  // İsteğe bağlı: canlı kaynaklar için
  subscribe({ spec }, onData, onError) {
    const stop = watchStore(String(spec.store), (rows) => onData({ rows }), onError);
    return stop;
  },
});
```

`fetch`, `{ rows, total?, cursor?, hasMore? }` döndürür; `scope` içinde `filters` ve `params`
vardır, `signal` iptal için gelir. Kimlik bilgileri spec'te değil, `render(..., { auth })`
seçeneklerinde taşınır; adaptör bunlara `ctx.options` üzerinden ulaşır.

## İfade fonksiyonu ve toplayıcı

```js
import { registerAggregator, registerFunction } from "./codlook-chart/src/index.js";

registerFunction("kdvli", (tutar, oran = 20) => (Number(tutar) * (100 + Number(oran))) / 100);
registerAggregator("medyan", (values) => {
  const nums = values.map(Number).filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
});
```

Artık `"text": "{{ kdvli(tutar, 10) }}"`, `"aggregates": [{ "field": "tutar", "fn": "medyan" }]` ve
pivot `values` içinde `"fn": "medyan"` çalışır. İfade motoru sandbox'lıdır: fonksiyonlar yalnızca
argümanlarını görür, `this`, `globalThis` ve prototip zinciri erişilemez.

## Tema ve geçiş

```js
import { lightTheme, registerMigration, registerTheme } from "./codlook-chart/src/index.js";

registerTheme("kurumsal", { ...lightTheme, colors: { ...lightTheme.colors, primary: "#0e7490" } });
registerMigration(1, (spec) => ({ ...spec, version: 2 })); // spec sürüm 1 → 2 (gelecek sürümler için)
```

## Kurallar

- Eklenti kodu `src/` içindeki iç modülleri değil, giriş noktasını içe aktarır; iç yollar sürümler
  arasında değişebilir.
- Üçüncü parti kütüphaneyi eklenti kendi yükler (`import()`), Codlook Chart'ın `vendor/` dizinine
  dokunmaz.
- Güvenlik modeli korunur: HTML üretiyorsanız `sanitizeHtml` ile temizleyin, URL kullanıyorsanız
  `assertRequestUrl` ile şemayı denetleyin.
- Test edin: `tests/core/plugins.test.js` bu sayfadaki örneklerin aynısını çalıştırır.
