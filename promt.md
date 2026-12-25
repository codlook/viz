# PROJECT: Open Source Business Intelligence, Reporting & Visualization Engine

## 1. PROJE TANIMI VE ANA HEDEF

Kendini kıdemli yazılım mimarı, senior JavaScript/TypeScript geliştiricisi, veri görselleştirme uzmanı, BI sistemleri mimarı ve test mühendisi olarak konumlandır.

Amacımız DevExpress, Syncfusion, Highcharts ve benzeri ticari ürünlere alternatif olabilecek, tamamen açık kaynaklı, ücretsiz, profesyonel, yüksek performanslı ve ticari projelerde kullanılabilir bir JavaScript/TypeScript tabanlı raporlama ve veri görselleştirme kütüphanesi geliştirmektir.

Bu proje sıradan bir grafik kütüphanesi olmayacaktır.

Hedefimiz:

- Business Intelligence (BI)
- Advanced Reporting
- Financial Reporting
- Data Visualization
- Interactive Data Grid
- Dashboard Engine
- Map Visualization
- Data Analytics
- JSON-Based UI Configuration
- REST API Integration
- GraphQL Integration
- Export Engine
- Report Designer

özelliklerini tek bir bütünleşik ekosistemde sunmaktır.

Kütüphane özellikle muhasebe, finans, ticaret, stok, cari hesap, satış, tahsilat, ödeme, borç-alacak, gelir-gider ve işletme yönetimi yazılımlarında kullanılabilecek profesyonel bir altyapı sunmalıdır.

Önemli kullanım senaryolarından biri Logo muhasebe ve ticari yazılımlarından elde edilen verilerin analiz edilmesi, raporlanması ve görselleştirilmesidir.

Ancak proje yalnızca Logo'ya bağımlı olmamalı, her türlü REST API, GraphQL servisi, SQL tabanlı backend ve JSON veri kaynağıyla çalışabilmelidir.

## 2. TEMEL GELİŞTİRME PRENSİPLERİ

Aşağıdaki prensipler zorunludur:

1. Öncelik açık kaynak ve ücretsiz lisanslı kütüphanelerdir.
2. Ticari lisans gerektiren bağımlılıklar kullanılmamalıdır.
3. MIT, Apache-2.0, BSD gibi uygun açık kaynak lisansları tercih edilmelidir.
4. Gereksiz bağımlılıklardan kaçınılmalıdır.
5. Performans, güvenlik ve sürdürülebilirlik öncelikli olmalıdır.
6. KISS, DRY ve SOLID prensipleri uygulanmalıdır.
7. Modüler ve genişletilebilir bir mimari kurulmalıdır.
8. Framework bağımlılığı minimum seviyede tutulmalıdır.
9. JSON tabanlı konfigürasyon ana kullanım yöntemi olmalıdır.
10. REST API ve GraphQL birinci sınıf veri kaynakları olarak desteklenmelidir.

Kod kalitesi profesyonel açık kaynak projelerinin seviyesinde olmalıdır.

Her modül bağımsız geliştirilebilmeli, test edilebilmeli ve gerektiğinde değiştirilebilmelidir.

## 3. TEKNOLOJİ VE AÇIK KAYNAK ARAŞTIRMASI

Kodlamaya başlamadan önce kapsamlı bir teknoloji araştırması yap.

Aşağıdaki kütüphaneleri ve benzer alternatiflerini karşılaştır:

### Grafik sistemleri
- Apache ECharts
- Chart.js
- D3.js
- Plotly.js
- uPlot
- Observable Plot

### Tablo ve DataGrid sistemleri
- Tabulator
- TanStack Table
- AG Grid Community
- Grid.js
- SlickGrid

### Harita sistemleri
- Leaflet
- MapLibre GL JS
- OpenLayers
- Apache ECharts Map

### Finansal hesaplama
- Decimal.js
- Big.js
- Dinero.js
- date-fns

### PDF ve Excel
- jsPDF
- pdfmake
- ExcelJS
- SheetJS Community Edition
- PptxGenJS

### Dokümantasyon
- VitePress
- Docusaurus
- Nextra
- Özel HTML tabanlı dokümantasyon sistemi

Her alternatif için şu bilgileri değerlendir:

- Lisans türü
- Ticari kullanım izni
- Ücretsiz özellikler
- Kısıtlamalar
- Performans
- Büyük veri desteği
- Geliştirilebilirlik
- REST API uyumluluğu
- GraphQL uyumluluğu
- JSON konfigürasyon desteği
- Mobil uyumluluk
- Bakım ve güncelleme durumu

Güncel lisansları ve sürümleri resmi kaynaklardan doğrula.

Özellikle AG Grid Community gibi açık kaynak çekirdek ile ticari özellikleri ayrılmış ürünlerde lisans sınırlarını incele.

Ücretli özelliklere bağımlı bir mimari kurma.

Araştırmanın sonunda kullanılacak teknolojileri seç ve nedenlerini ARCHITECTURE.md dosyasında açıkla.

## 4. GENEL MİMARİ

Proje modüler bir yapıda geliştirilmeli.

Önerilen modüller:

- Core Engine
- Chart Engine
- DataGrid Engine
- Map Engine
- Financial Engine
- Report Engine
- Dashboard Engine
- DataSource Engine
- Export Engine
- Theme Engine
- Designer Engine
- Plugin/Extension API
- Documentation System

Her modülün sorumlulukları açıkça belirlenmelidir.

Örnek proje yapısı:

```text
project/
├── packages/
│   ├── core/
│   ├── charts/
│   ├── datagrid/
│   ├── maps/
│   ├── finance/
│   ├── reports/
│   ├── dashboard/
│   ├── datasource/
│   ├── export/
│   ├── themes/
│   └── designer/
│
├── docs/
│   ├── index.html
│   ├── guides/
│   ├── api/
│   ├── examples/
│   ├── tutorials/
│   └── assets/
│
├── examples/
├── tests/
├── benchmarks/
├── scripts/
├── playground/
├── README.md
├── ARCHITECTURE.md
├── ROADMAP.md
├── SECURITY.md
├── CONTRIBUTING.md
└── LICENSE
```

Bu yapı başlangıç önerisidir. Gerçek geliştirme ihtiyaçlarına göre iyileştirilebilir.

Gereksiz modüller veya paketler oluşturma.

## 5. JSON TABANLI ANA SİSTEM

Kütüphanenin en önemli özelliği JSON üzerinden çalışabilmesidir.

Kullanıcı grafik, tablo, harita veya rapor oluşturmak için karmaşık JavaScript kodları yazmak zorunda kalmamalıdır.

Örnek:

```javascript
const report = {
  type: "report",
  title: "Aylık Satış Raporu",

  datasource: {
    type: "rest",
    url: "/api/reports/sales",
    method: "GET"
  },

  components: [
    {
      type: "stat",
      title: "Toplam Satış",
      field: "total_sales",
      format: "currency",
      currency: "TRY"
    },
    {
      type: "chart",
      chart: "line",
      title: "Aylık Satış Grafiği",
      xField: "month",
      yField: "sales"
    },
    {
      type: "table",
      title: "Satış Detayları",
      columns: [
        { field: "customer", title: "Müşteri" },
        { field: "sales", title: "Satış", format: "currency" }
      ]
    }
  ]
};

Library.render("#app", report);
```

Bu örnek kavramsaldır. Gerçek JSON şeması ve API tasarımı geliştirme aşamasında oluşturulmalıdır.

### JSON Engine gereksinimleri

- JSON Schema doğrulaması.
- Tip güvenliği.
- Varsayılan değerler.
- Koşullu bileşenler.
- Dinamik veri bağlama.
- Filtreleme.
- Sıralama.
- Gruplama.
- Toplam alma.
- Alt toplamlar.
- Hesaplanmış alanlar.
- Tarih ve sayı formatlama.
- Bileşenler arası veri paylaşımı.
- Hata yönetimi.
- Versiyonlama ve geriye dönük uyumluluk.

JSON konfigürasyonlarında güvenli olmayan eval veya Function kullanımından kaçın.

Dinamik hesaplamalar için kontrollü bir expression engine geliştir.

## 6. CHART ENGINE – PROFESYONEL GRAFİK SİSTEMİ

Grafik sistemi piyasada iş yapabilecek kalitede olmalıdır.

En az aşağıdaki grafik türlerini destekle:

### Temel grafikler
- Line Chart
- Area Chart
- Bar Chart
- Horizontal Bar
- Column Chart
- Pie Chart
- Donut Chart
- Scatter Chart
- Bubble Chart
- Radar Chart
- Funnel Chart
- Gauge Chart
- Treemap
- Heatmap
- Waterfall Chart
- Sankey Chart
- Candlestick Chart

### Finansal grafikler
- Gelir-Gider Grafiği
- Borç-Alacak Grafiği
- Tahsilat-Ödeme Grafiği
- Nakit Akış Grafiği
- Kâr-Zarar Grafiği
- Bakiye Grafiği
- Bütçe-Gerçekleşen Karşılaştırması

### Gelişmiş özellikler
- Zoom
- Pan
- Tooltip
- Legend
- Crosshair
- Multiple Y Axis
- Stacked Charts
- Drill Down
- Drill Up
- Responsive Layout
- Animation
- Custom Colors
- Gradient
- Data Labels
- Threshold Lines
- Reference Lines
- Export PNG/SVG
- Interactive Filtering

Grafikler hem küçük dashboard bileşenlerinde hem de büyük rapor sayfalarında düzgün görünmelidir.

Büyük veri setlerinde Canvas, SVG veya WebGL kullanımını uygun şekilde değerlendir.

Grafik motorunun veri işleme katmanı ile görsel çizim katmanı birbirinden ayrılmalıdır.

## 7. DATAGRID ENGINE – GELİŞMİŞ TABLO SİSTEMİ

Tablolar DevExpress ve Syncfusion seviyesine yaklaşabilecek profesyonellikte olmalıdır.

Zorunlu özellikler:

- Column Sorting
- Multi Column Sorting
- Filtering
- Advanced Filtering
- Global Search
- Column Resizing
- Column Reordering
- Column Visibility
- Frozen Columns
- Frozen Rows
- Pagination
- Virtual Scrolling
- Row Selection
- Multi Selection
- Grouping
- Aggregation
- Subtotals
- Grand Totals
- Nested Rows
- Master Detail
- Row Expansion
- Custom Cell Rendering
- Conditional Formatting
- Editable Cells
- Copy/Paste
- CSV Export
- Excel Export
- Print View
- Responsive Mode

### Finansal tablolar

Özel finansal tablo özellikleri geliştir:

- Borç
- Alacak
- Bakiye
- Devir
- Tahsilat
- Ödeme
- Kalan
- Vade
- Gecikme
- Kâr
- Zarar
- Vergi
- KDV
- Döviz
- Kur
- Toplam
- Alt Toplam

Pozitif ve negatif değerlerin görsel olarak ayırt edilmesini sağla.

Kullanıcı kolon bazında para birimi, sayı formatı ve hassasiyet tanımlayabilmelidir.

## 8. MAP ENGINE – HARİTA VE KONUM ANALİZİ

Harita sistemi de kütüphanenin önemli parçalarından biri olmalıdır.

Aşağıdaki özellikleri destekle:

- Interactive Maps
- Marker
- Marker Clustering
- Heatmap
- GeoJSON
- Polygon
- Polyline
- Circle
- Custom Icons
- Tooltip
- Popup
- Multiple Layers
- Choropleth Maps
- Region Coloring
- Location Filtering
- Map Legend
- Zoom Controls
- Fullscreen
- Export

Türkiye haritası ve il/ilçe bazında bölgesel analizler yapılabilmelidir.

Örnek kullanım alanları:

- Şehirlere göre satış dağılımı.
- Bölgelere göre tahsilat.
- Müşteri lokasyonları.
- Bayi dağılımı.
- Şube performansı.
- Satış yoğunluğu.
- Bölgesel gelir-gider analizi.

Harita sağlayıcısı bağımsız bir yapı kurulmalıdır.

MapLibre veya Leaflet gibi açık kaynaklı teknolojileri değerlendir.

Harita altyapısı ile harita verisi ve tile sağlayıcısının lisanslarını birbirinden ayrı ele al.

Ücretsiz harita verisi kullanımının servis sağlayıcısına göre değişebileceğini dokümante et.

## 9. FINANCIAL ENGINE – HASSAS FİNANSAL HESAPLAMA

Bu modül özel önem taşımaktadır.

Muhasebe ve finans raporlamalarında JavaScript Number veri tipinin doğrudan para hesaplamalarında kullanılmasından kaçınılmalıdır.

Decimal.js veya Big.js gibi lisansı uygun bir decimal hesaplama altyapısı değerlendir.

Aşağıdaki işlemler desteklenmelidir:

- Toplama
- Çıkarma
- Çarpma
- Bölme
- Yüzde
- KDV
- İskonto
- Tevkifat
- Döviz dönüşümü
- Kur farkı
- Borç-Alacak
- Bakiye
- Faiz
- Vade farkı
- Tahsilat
- Ödeme
- Kâr-Zarar
- Brüt Kâr
- Net Kâr
- Ortalama
- Ağırlıklı Ortalama

### Finansal doğruluk

- Decimal arithmetic.
- Configurable precision.
- Explicit rounding modes.
- Currency-aware formatting.
- Negative value handling.
- Null and missing value handling.
- Deterministic calculations.
- Reproducible financial reports.

Hesaplamalarda yuvarlama kuralları açıkça tanımlanmalıdır.

Görsel formatlama ile hesaplama mantığı birbirinden ayrılmalıdır.

Her finansal fonksiyon için birim testleri ve sınır değer testleri hazırlanmalıdır.

## 10. REPORT ENGINE – PROFESYONEL RAPORLAMA

Bu projenin en önemli modüllerinden biri rapor motorudur.

Raporlar yalnızca grafik ve tablolardan oluşmamalıdır.

Kurumsal işletmelerin kullanabileceği profesyonel rapor çıktıları hazırlanmalıdır.

### Rapor türleri

- Satış Raporu
- Cari Hesap Ekstresi
- Müşteri Bakiye Raporu
- Tedarikçi Raporu
- Borç-Alacak Raporu
- Kasa Raporu
- Banka Raporu
- Gelir-Gider Raporu
- Kâr-Zarar Raporu
- Stok Raporu
- Stok Hareketleri
- Tahsilat Raporu
- Ödeme Raporu
- Fatura Raporu
- Vergi Raporu
- KDV Raporu
- Yaşlandırma Raporu
- Nakit Akış Raporu
- Yönetici Özeti

### Profesyonel rapor özellikleri

- Company Logo
- Report Title
- Subtitle
- Report Date
- Date Range
- Currency
- Filters Summary
- Header
- Footer
- Page Number
- Page Break
- Grouping
- Nested Grouping
- Subtotals
- Grand Totals
- Conditional Formatting
- Charts
- Tables
- Summary Cards
- Watermark
- Custom Fonts
- Custom Colors
- Landscape / Portrait
- A4 / A3 / Letter
- Print Preview

Rapor tasarımı hem JSON üzerinden hem de ileride geliştirilecek görsel tasarım aracı üzerinden yapılabilmelidir.

### Export Engine

Aşağıdaki çıktılar desteklenmelidir:

- PDF
- Excel XLSX
- CSV
- JSON
- HTML
- PNG
- SVG

PDF çıktıları profesyonel ve baskıya uygun olmalıdır.

Excel çıktılarında mümkün olduğunca hücre formatları, sayısal tipler, formüller ve toplamlar korunmalıdır.

Çok sayfalı raporlarda sayfa taşması, tablo başlıklarının tekrarlanması ve satır bölünmesi kontrol edilmelidir.

## 11. DASHBOARD ENGINE

Kullanıcı birden fazla bileşeni tek ekranda birleştirebilmelidir.

Özellikler:

- Grid Layout
- Responsive Layout
- Drag and Drop
- Resize Widgets
- Widget Management
- Multiple Dashboards
- Dashboard Templates
- Global Filters
- Date Range Filter
- Cross Filtering
- Shared Data Sources
- Real-time Updates
- WebSocket Integration
- Save / Load Layout

Dashboard tanımları JSON olarak saklanabilmelidir.

## 12. DATASOURCE ENGINE – REST API VE GRAPHQL

REST API ve GraphQL birinci sınıf desteklenmelidir.

### REST API

- GET
- POST
- PUT
- PATCH
- DELETE
- Query Parameters
- Headers
- Bearer Token
- API Key
- Custom Authentication
- Pagination
- Cursor Pagination
- Server Side Filtering
- Server Side Sorting
- Server Side Grouping
- Request Cancellation
- Timeout
- Retry
- Error Handling
- Response Mapping

### GraphQL

- Query
- Mutation
- Variables
- Custom Headers
- Pagination
- Cursor Connections
- Error Handling
- Nested Data Mapping

### Veri kaynağı örneği

```json
{
  "type": "rest",
  "name": "sales",
  "url": "/api/v1/reports/sales",
  "method": "GET",
  "params": {
    "start_date": "{{filters.startDate}}",
    "end_date": "{{filters.endDate}}"
  },
  "pagination": {
    "mode": "server",
    "pageSize": 50
  },
  "mapping": {
    "items": "data.items",
    "total": "data.total"
  }
}
```

Veri kaynağı adaptörleri bağımsız tasarlanmalıdır.

Kütüphane herhangi bir backend teknolojisine bağımlı olmamalıdır.

## 13. REPORT DESIGNER

İlerleyen aşamada görsel rapor tasarım aracı geliştirilebilmelidir.

Tasarım aracı aşağıdaki yeteneklere sahip olmalıdır:

- Drag & Drop Components
- Component Library
- Chart Selection
- Table Builder
- Filter Builder
- Data Source Selection
- Column Configuration
- Layout Designer
- Theme Editor
- Preview Mode
- JSON Editor
- JSON Import
- JSON Export

Kullanıcı teknik bilgiye sahip olmadan temel raporlarını oluşturabilmelidir.

Designer çıktısı doğrudan Core Engine tarafından çalıştırılabilen JSON olmalıdır.

## 14. THEME ENGINE

Profesyonel tema altyapısı oluştur.

En az aşağıdaki temalar bulunmalıdır:

- Light
- Dark
- Corporate
- Financial
- Minimal
- Modern

Tema özellikleri:

- Color Palette
- Typography
- Font Size
- Border
- Radius
- Spacing
- Shadows
- Chart Colors
- Table Styles
- Report Styles

CSS değişkenleri üzerinden özelleştirme desteklenmelidir.

Kullanıcı kendi temasını JSON ile oluşturabilmelidir.

## 15. GÜVENLİK

Aşağıdaki konular zorunlu olarak ele alınmalıdır:

- XSS Protection
- HTML Sanitization
- Safe Rendering
- URL Validation
- JSON Schema Validation
- Expression Engine Security
- SSRF Risk Awareness
- API Token Handling
- Sensitive Data Protection
- CSP Compatibility
- Dependency Security
- Prototype Pollution Protection

API anahtarları ve hassas bilgiler JSON rapor tanımlarına gömülmemelidir.

Kütüphane güvenilir veri ile kullanıcı tarafından girilen veriyi ayırt etmelidir.

Harici URL'lere istek gönderilirken uygulama tarafındaki güvenlik politikalarıyla uyumlu çalışmalıdır.

## 16. PERFORMANS

Performans temel tasarım kriterlerinden biridir.

Aşağıdaki teknikleri değerlendir:

- Tree Shaking
- Lazy Loading
- Code Splitting
- Virtual Scrolling
- Incremental Rendering
- Web Workers
- Canvas Rendering
- Data Decimation
- Memoization
- Efficient Data Transformation
- Shared Data Processing
- Request Deduplication

Büyük tablolar ve grafiklerde gereksiz DOM oluşturulmamalıdır.

Kullanılmayan modüller ana pakete dahil edilmemelidir.

### Benchmark testleri

En az şu senaryoları ölç:

- 1.000 satır tablo
- 10.000 satır tablo
- 100.000 satır tablo
- 1 milyon satırlık veri işleme
- 10.000 grafik veri noktası
- 100.000 grafik veri noktası
- 10.000 harita marker'ı
- Çok bileşenli dashboard
- Büyük finansal rapor oluşturma
- PDF export
- Excel export

Render süresi, bellek tüketimi, veri işleme süresi ve paket boyutu ölçülmelidir.

Test sonuçları gerçek ölçümlere dayanmalıdır. Tahmini performans değerleri yayınlanmamalıdır.

## 17. TEST STRATEJİSİ

Testler sonradan eklenen bir özellik değil, geliştirme sürecinin zorunlu parçası olmalıdır.

### Unit Tests

Her modül bağımsız test edilmelidir.

### Integration Tests

- REST API entegrasyonu
- GraphQL entegrasyonu
- Chart + DataSource
- Table + DataSource
- Report + Chart
- Report + Table
- Dashboard + Widgets
- Export + Report

### Financial Tests

- Decimal precision
- Rounding
- Negative numbers
- Currency conversion
- VAT
- Discount
- Balance
- Large numbers
- Zero division
- Null values

### Visual Tests

Grafik, tablo, dashboard ve rapor görünümleri için görsel regresyon testleri hazırlanmalıdır.

### E2E Tests

Kullanıcının rapor oluşturmasından PDF ve Excel çıktısı almasına kadar gerçek kullanım senaryoları test edilmelidir.

### Security Tests

- XSS
- Unsafe expressions
- Malformed JSON
- Invalid URLs
- Prototype pollution
- Malicious HTML
- Dependency vulnerabilities

### CI/CD

Her commit ve pull request aşamasında:

1. Lint
2. Type Check
3. Unit Tests
4. Integration Tests
5. Security Checks
6. Build
7. Bundle Size Check
8. Critical Regression Tests

çalıştırılmalıdır.

Başarısız testlerle yeni sürüm yayınlanmamalıdır.

## 18. DOKÜMANTASYON SİTESİ

Dokümantasyon sıradan bir README dosyasından ibaret olmamalıdır.

Profesyonel, modern, hızlı, responsive ve kaliteli bir HTML dokümantasyon sitesi oluştur.

En önemli şart:

**Dokümantasyon sitesi, geliştirilen kendi kütüphanemizin bileşenleri kullanılarak oluşturulmalıdır.**

Bu, kütüphanenin gerçek dünyadaki ilk büyük kullanım ve doğrulama projesi olacaktır.

Dokümantasyon sitesi mümkün olduğunca kendi Chart Engine, DataGrid, Theme Engine, Report Engine ve diğer bileşenlerini kullanmalıdır.

Kütüphanenin henüz desteklemediği bir özelliği dokümantasyon sitesinde varmış gibi göstermemelidir.

### Dokümantasyon tasarımı

- Modern Developer Portal
- Responsive Layout
- Sidebar Navigation
- Search
- Breadcrumbs
- Code Examples
- Live Playground
- JSON Editor
- Interactive Examples
- Copy Code
- Light / Dark Mode
- Component Gallery
- API Reference
- Version Information

### Dokümantasyon sayfaları

1. Introduction
2. Installation
3. Quick Start
4. Architecture
5. Core Engine
6. JSON Configuration
7. Chart Engine
8. DataGrid
9. Map Engine
10. Financial Engine
11. Report Engine
12. Dashboard
13. REST API
14. GraphQL
15. Data Sources
16. Export Engine
17. Theme Engine
18. Designer
19. Security
20. Performance
21. Testing
22. API Reference
23. Examples
24. Migration Guide
25. FAQ
26. Troubleshooting
27. Changelog
28. Roadmap
29. Contributing

Her modül için çalışan örnekler hazırlanmalıdır.

Dokümantasyon sitesinde canlı örnekler bulunmalıdır.

Örneğin kullanıcı JSON editöründe aşağıdaki gibi bir tanım yazdığında grafik anında güncellenebilmelidir:

```json
{
  "type": "chart",
  "chart": "bar",
  "title": "Satış Analizi",
  "data": [
    { "month": "Ocak", "sales": 12000 },
    { "month": "Şubat", "sales": 18000 },
    { "month": "Mart", "sales": 25000 }
  ],
  "xField": "month",
  "yField": "sales"
}
```

Dokümantasyon sitesi yalnızca tanıtım amaçlı değil, gerçek bir geliştirici çalışma alanı olmalıdır.

## 19. ÖRNEK UYGULAMALAR

Kütüphanenin kabiliyetlerini göstermek için gerçekçi örnekler oluştur.

### Örnek 1: Finans Dashboard

- Toplam satış
- Toplam tahsilat
- Toplam ödeme
- Açık hesap
- Borç-alacak dengesi
- Aylık gelir-gider
- Satış grafiği
- Son işlemler tablosu

### Örnek 2: Cari Hesap Ekstresi

- Müşteri bilgileri
- Tarih aralığı
- Borç
- Alacak
- Bakiye
- Devir
- İşlem detayları
- Genel toplam
- PDF ve Excel export

### Örnek 3: Stok Analizi

- Ürün bazında stok
- Depo dağılımı
- Stok hareketleri
- Kritik stok uyarısı
- Stok değerleme

### Örnek 4: Bölgesel Satış Analizi

- Türkiye haritası
- İl bazında satış
- Marker ve heatmap
- Bölgesel karşılaştırma
- Filtreleme

### Örnek 5: Yönetici Raporu

- KPI kartları
- Gelir-gider
- Kâr-zarar
- Aylık karşılaştırma
- En iyi müşteriler
- En çok satılan ürünler
- PDF raporu

Bütün örnekler mümkün olduğunca JSON üzerinden çalışmalıdır.

## 20. SÜRÜMLEME VE YAYINLAMA

Proje profesyonel açık kaynak projesi standartlarında hazırlanmalıdır.

- Semantic Versioning
- Changelog
- Release Notes
- Git Tags
- Package Versioning
- Build Artifacts
- TypeScript Definitions
- ESM Support
- Uygun CommonJS desteği
- CDN Build
- npm Package
- License
- Contribution Guide

Core Engine ve modüller bağımsız import edilebilmelidir.

Örneğin:

```javascript
import { Core } from "library";
import { Chart } from "library/charts";
import { DataGrid } from "library/datagrid";
import { Map } from "library/maps";
import { Report } from "library/reports";
```

Gerçek paket adları ve export yapısı mimari karar aşamasında kesinleştirilmelidir.

## 21. GELİŞTİRME AŞAMALARI

Projeyi tek seferde kontrolsüz biçimde geliştirme.

Aşağıdaki aşamaları uygula:

### PHASE 1 – Research & Architecture

- Teknoloji araştırması
- Lisans analizi
- Mimari kararlar
- Modül tasarımı
- JSON Schema
- Proje iskeleti

Çıktılar:
- ARCHITECTURE.md
- TECHNOLOGY-RESEARCH.md
- LICENSE-AUDIT.md
- ROADMAP.md

### PHASE 2 – Core Engine

- JSON parser
- Schema validation
- Component registry
- Data binding
- Event system
- Theme system
- Error handling

### PHASE 3 – Chart Engine

- Grafik altyapısı
- Grafik türleri
- Interactions
- Responsive
- Export

### PHASE 4 – DataGrid

- Tablo altyapısı
- Filtreleme
- Sıralama
- Gruplama
- Aggregation
- Virtualization

### PHASE 5 – Financial Engine

- Decimal calculations
- Currency
- VAT
- Discount
- Balance
- Financial formatting

### PHASE 6 – Report Engine

- Report schema
- Report layout
- Header/footer
- Pagination
- Grouping
- PDF
- Excel

### PHASE 7 – Map Engine

- Interactive map
- Markers
- Heatmap
- GeoJSON
- Choropleth

### PHASE 8 – DataSource & Dashboard

- REST
- GraphQL
- WebSocket
- Filters
- Dashboard layout

### PHASE 9 – Designer

- Drag and drop
- JSON editor
- Preview
- Component configuration

### PHASE 10 – Documentation

- HTML developer portal
- Live examples
- Playground
- API documentation
- Kütüphanenin kendi bileşenleriyle oluşturulmuş dokümantasyon arayüzü

### PHASE 11 – Testing & Optimization

- Unit tests
- Integration tests
- E2E
- Security
- Performance
- Visual regression
- Bundle optimization

### PHASE 12 – Release

- Final audit
- Documentation review
- Package build
- Versioning
- Release preparation

## 22. GELİŞTİRME KALİTE KURALLARI

Şu kurallara kesinlikle uy:

1. Önce mevcut repository yapısını incele.
2. README ve diğer Markdown dokümanlarını oku.
3. Var olan kodu anlamadan yeniden yazma.
4. Gereksiz paket ekleme.
5. Her bağımlılığın neden kullanıldığını açıkla.
6. Lisansı uygun olmayan bağımlılık kullanma.
7. Çalışmayan örnek kod bırakma.
8. Test edilmemiş özellikleri tamamlanmış gösterme.
9. TODO ve FIXME alanlarını takip et.
10. Kritik özelliklerde test yazmadan ilerleme.
11. API tasarımını tutarlı tut.
12. JSON şemalarında geriye dönük uyumluluğu gözet.
13. Hataları sessizce yutma.
14. Performans sorunlarını ölçmeden optimizasyon yaptığını iddia etme.
15. Güvenlik açıklarını erteleme.
16. Kullanılmayan kodları ve bağımlılıkları temizle.

Kod dili İngilizce olmalıdır.

Açıklamalar ve geliştirme raporları Türkçe hazırlanmalıdır.

## 23. SON KABUL KRİTERLERİ

Proje tamamlandı denilebilmesi için aşağıdaki koşullar sağlanmalıdır:

- [ ] Core Engine çalışıyor.
- [ ] JSON konfigürasyonu doğrulanıyor.
- [ ] Grafikler çalışıyor.
- [ ] DataGrid çalışıyor.
- [ ] Finansal hesaplamalar doğrulanıyor.
- [ ] Harita sistemi çalışıyor.
- [ ] REST API bağlantısı çalışıyor.
- [ ] GraphQL bağlantısı çalışıyor.
- [ ] Dashboard oluşturulabiliyor.
- [ ] PDF export çalışıyor.
- [ ] Excel export çalışıyor.
- [ ] HTML rapor oluşturulabiliyor.
- [ ] Responsive tasarım çalışıyor.
- [ ] Güvenlik testleri geçiyor.
- [ ] Unit testler geçiyor.
- [ ] Integration testler geçiyor.
- [ ] E2E testler geçiyor.
- [ ] Benchmark sonuçları raporlanmış.
- [ ] Bağımlılık lisansları doğrulanmış.
- [ ] Dokümantasyon sitesi çalışıyor.
- [ ] Dokümantasyon kendi kütüphanemizi kullanıyor.
- [ ] Örnek projeler çalışıyor.
- [ ] npm paketi oluşturulabiliyor.

## 24. SON TALİMAT

Bu projeyi yalnızca bir demo veya görsel prototip olarak geliştirme.

Gerçek uygulamalarda kullanılabilecek, uzun süre geliştirilebilecek, güvenilir ve profesyonel bir açık kaynak yazılım ürünü ortaya çıkar.

DevExpress ve Syncfusion ile bütün özelliklerde birebir rekabet etmek zorunda değiliz. Ancak hedef kullanım alanlarında yeterli kaliteyi, esnekliği ve performansı sunmalıyız.

Öncelik:

1. Doğru mimari.
2. Güvenilir finansal hesaplamalar.
3. Profesyonel raporlama.
4. Kaliteli grafikler.
5. Güçlü DataGrid.
6. JSON tabanlı kullanım.
7. REST API ve GraphQL uyumluluğu.
8. Açık kaynak ve lisans güvenliği.
9. Performans.
10. Geliştirici deneyimi.

İlk olarak mevcut repository'yi incele, araştırma yap ve mimari kararları dokümante et.

Ardından geliştirme aşamalarına geç.

Her aşama sonunda:
- Yapılan işleri açıkla.
- Değişen dosyaları listele.
- Test sonuçlarını bildir.
- Eksik özellikleri belirt.
- Performans sonuçlarını paylaş.
- Bir sonraki aşamayı planla.

Bütün proje boyunca gerçek kod, gerçek test ve gerçek ölçüm kullan.

**Hedefimiz: JSON ile çalışan, açık kaynaklı, profesyonel bir Reporting, BI & Data Visualization Platform oluşturmaktır.**