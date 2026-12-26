# Örnekler

Her motor için çalışan örnek sayfalar ve benchmark'lar depoyla gelir (`examples/`, `benchmarks/`).
Aşağıdaki kartlar `row` + `html` bileşenleriyle çizilir; bağlantılar yeni sekmede açılır. Bu
sayfanın devamında bileşen galerisi ve birleşik senaryolar yer alır.

## Örnek sayfalar

```cv-gallery
[
  { "title": "Core: KPI satırı ve hesaplanmış alanlar", "description": "stat, text, html, row, column; filtre ve ifade şablonları.", "href": "../../examples/index.html", "tags": ["core"] },
  { "title": "Chart Engine", "description": "17 grafik türü, finansal ön ayarlar, eşikler, drill-down, dışa aktarma.", "href": "../../examples/charts.html", "tags": ["chart"] },
  { "title": "DataGrid", "description": "100.000 satır sanal kaydırma, gruplama, düzenleme, seçim, detail satırları.", "href": "../../examples/datagrid.html", "tags": ["table"] },
  { "title": "Financial Engine", "description": "Fatura, KDV/tevkifat, kur farkı, yaşlandırma ve vade hesapları.", "href": "../../examples/finance.html", "tags": ["finance"] },
  { "title": "Report Engine", "description": "Cari ekstre, yaşlandırma, KDV raporu; PDF/Excel/HTML çıktısı.", "href": "../../examples/reports.html", "tags": ["report"] },
  { "title": "Map Engine", "description": "İşaretçi, küme, ısı, rota ve Türkiye il choropleth'i.", "href": "../../examples/maps.html", "tags": ["map"] },
  { "title": "DataSource", "description": "REST (sayfalama, kimlik, yeniden deneme, CSV), GraphQL, WebSocket, polling.", "href": "../../examples/datasource.html", "tags": ["rest", "graphql", "websocket"] },
  { "title": "Dashboard", "description": "KPI şablonları, global filtreler, çapraz filtre, sayfalar, canlı veri, koyu tema.", "href": "../../examples/dashboard.html", "tags": ["dashboard"] },
  { "title": "Designer", "description": "Sürükle-bırak rapor ve dashboard tasarımı, JSON içe/dışa aktarma.", "href": "../../examples/designer.html", "tags": ["designer"] }
]
```

## Benchmark sayfaları

```cv-gallery
[
  { "title": "Charts", "href": "../../benchmarks/charts.html", "description": "Tür bazında ilk çizim, büyük seri modu." },
  { "title": "DataGrid", "href": "../../benchmarks/datagrid.html", "description": "Render, sıralama, filtre, arama, gruplama, heap." },
  { "title": "Finance", "href": "../../benchmarks/finance.html", "description": "Number vs Decimal, pipeline, fatura, yaşlandırma." },
  { "title": "Reports", "href": "../../benchmarks/reports.html", "description": "Model, HTML, PDF, Excel üretimi." },
  { "title": "Maps", "href": "../../benchmarks/maps.html", "description": "Markers, cluster, heat, choropleth." },
  { "title": "Dashboard", "href": "../../benchmarks/dashboard.html", "description": "Widget sayısına göre render, filtre, yerleşim, REST." },
  { "title": "Designer", "href": "../../benchmarks/designer.html", "description": "Model, geçmiş, form üretimi, tuval." },
  { "title": "Docs", "href": "../../benchmarks/docs.html", "description": "Markdown ayrıştırma, arama dizini, sayfa geçişi." }
]
```

## Bileşen galerisi

Kayıtlı her bileşen türü, açıklaması ve küçük bir canlı örnekle:

```cv-components
```

## Finans dashboard'u

Spec'teki "Örnek 1" senaryosu: toplam satış, tahsilat, ödeme, açık hesap, borç-alacak dengesi, aylık
gelir-gider, satış grafiği ve son işlemler.

```json live stack
{
  "type": "dashboard",
  "title": "Finans panosu",
  "columns": 12,
  "rowHeight": 44,
  "toolbar": { "edit": false, "export": false },
  "data": [
    {
      "ay": "Oca",
      "tur": "satis",
      "cari": "Acme",
      "tutar": 42000,
      "tahsilat": 30000,
      "odeme": 12000
    },
    {
      "ay": "Şub",
      "tur": "satis",
      "cari": "Beta",
      "tutar": 38000,
      "tahsilat": 35000,
      "odeme": 15000
    },
    {
      "ay": "Mar",
      "tur": "satis",
      "cari": "Gama",
      "tutar": 51000,
      "tahsilat": 40000,
      "odeme": 18000
    },
    {
      "ay": "Nis",
      "tur": "satis",
      "cari": "Acme",
      "tutar": 47000,
      "tahsilat": 45000,
      "odeme": 20000
    }
  ],
  "templates": {
    "kpi": {
      "w": 3,
      "h": 2,
      "component": {
        "type": "stat",
        "label": "{{ tpl.label }}",
        "expr": "{{ tpl.expr }}",
        "format": "currency",
        "colorBySign": true
      }
    }
  },
  "widgets": [
    {
      "id": "s",
      "x": 0,
      "y": 0,
      "template": "kpi",
      "with": { "label": "Toplam satış", "expr": "sum(rows, 'tutar')" }
    },
    {
      "id": "t",
      "x": 3,
      "y": 0,
      "template": "kpi",
      "with": { "label": "Toplam tahsilat", "expr": "sum(rows, 'tahsilat')" }
    },
    {
      "id": "o",
      "x": 6,
      "y": 0,
      "template": "kpi",
      "with": { "label": "Toplam ödeme", "expr": "sum(rows, 'odeme')" }
    },
    {
      "id": "a",
      "x": 9,
      "y": 0,
      "template": "kpi",
      "with": { "label": "Açık hesap", "expr": "sum(rows, 'tutar') - sum(rows, 'tahsilat')" }
    },
    {
      "id": "c1",
      "x": 0,
      "y": 2,
      "w": 7,
      "h": 5,
      "title": "Aylık gelir-gider",
      "component": {
        "type": "chart",
        "preset": "income-expense",
        "xField": "ay",
        "fields": { "income": "tahsilat", "expense": "odeme" },
        "format": "currency",
        "animation": false
      }
    },
    {
      "id": "c2",
      "x": 7,
      "y": 2,
      "w": 5,
      "h": 5,
      "title": "Satış",
      "component": {
        "type": "chart",
        "chart": "area",
        "xField": "ay",
        "yField": "tutar",
        "format": "currency",
        "animation": false
      }
    },
    {
      "id": "t1",
      "x": 0,
      "y": 7,
      "w": 12,
      "h": 5,
      "title": "Son işlemler",
      "component": {
        "type": "table",
        "sort": "-tutar",
        "columns": [
          { "field": "ay", "header": "Ay" },
          { "field": "cari", "header": "Cari" },
          { "field": "tutar", "header": "Satış", "type": "number", "format": "currency" },
          { "field": "tahsilat", "header": "Tahsilat", "type": "number", "format": "currency" },
          {
            "field": "bakiye",
            "header": "Bakiye",
            "type": "number",
            "format": "currency",
            "expr": "tutar - tahsilat",
            "colorBySign": true
          }
        ],
        "compact": true,
        "pagination": false
      }
    }
  ]
}
```

## Cari hesap ekstresi (rapor)

```json live stack
{
  "type": "report",
  "title": "Cari Hesap Ekstresi",
  "subtitle": "Acme Ltd. · 2026 Q1",
  "company": { "name": "Örnek A.Ş." },
  "page": { "size": "A4", "orientation": "landscape" },
  "footer": { "right": "Sayfa {{ page }} / {{ pages }}" },
  "data": [
    {
      "tarih": "2026-01-05",
      "belge": "FT-2026-15",
      "aciklama": "Satış faturası",
      "borc": 12500,
      "alacak": 0
    },
    { "tarih": "2026-01-20", "belge": "HV-118", "aciklama": "Havale", "borc": 0, "alacak": 5000 },
    {
      "tarih": "2026-02-10",
      "belge": "FT-2026-41",
      "aciklama": "Satış faturası",
      "borc": 8400,
      "alacak": 0
    },
    {
      "tarih": "2026-03-02",
      "belge": "ÇK-77",
      "aciklama": "Çek tahsilatı",
      "borc": 0,
      "alacak": 10000
    }
  ],
  "components": [
    {
      "type": "row",
      "components": [
        { "type": "stat", "label": "Borç", "field": "borc", "fn": "sum", "format": "currency" },
        { "type": "stat", "label": "Alacak", "field": "alacak", "fn": "sum", "format": "currency" },
        {
          "type": "stat",
          "label": "Bakiye",
          "expr": "sum(rows, 'borc') - sum(rows, 'alacak')",
          "format": "currency",
          "colorBySign": true
        }
      ]
    },
    {
      "type": "table",
      "sectionTitle": "Hareketler",
      "columns": [
        { "field": "tarih", "header": "Tarih", "type": "date" },
        { "field": "belge", "header": "Belge" },
        { "field": "aciklama", "header": "Açıklama" },
        {
          "field": "borc",
          "header": "Borç",
          "type": "number",
          "format": "currency",
          "aggregate": "sum",
          "blankZero": true
        },
        {
          "field": "alacak",
          "header": "Alacak",
          "type": "number",
          "format": "currency",
          "aggregate": "sum",
          "blankZero": true
        }
      ]
    }
  ]
}
```

## Stok ısı haritası

```json live
{
  "type": "chart",
  "chart": "heatmap",
  "title": "Depo × ürün grubu stok devir hızı",
  "data": [
    { "depo": "İstanbul", "grup": "Elektronik", "devir": 8.2 },
    { "depo": "İstanbul", "grup": "Gıda", "devir": 14.1 },
    { "depo": "İstanbul", "grup": "Tekstil", "devir": 4.3 },
    { "depo": "Ankara", "grup": "Elektronik", "devir": 5.1 },
    { "depo": "Ankara", "grup": "Gıda", "devir": 11.7 },
    { "depo": "Ankara", "grup": "Tekstil", "devir": 3.2 },
    { "depo": "İzmir", "grup": "Elektronik", "devir": 6.4 },
    { "depo": "İzmir", "grup": "Gıda", "devir": 9.9 },
    { "depo": "İzmir", "grup": "Tekstil", "devir": 2.8 }
  ],
  "xField": "grup",
  "yField": "depo",
  "valueField": "devir",
  "labels": true,
  "height": 260,
  "animation": false
}
```

Daha fazlası için [Playground](#/playground)'da hazır örnekleri açın.
