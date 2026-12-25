// Playground presets: every entry is a complete spec that `render()` accepts as-is. A Deno test
// validates each one against the component schemas, so the portal never shows an unsupported spec.

const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const SALES = MONTHS.map((ay, i) => ({
  ay,
  satis: [12000, 18000, 25000, 22000, 27000, 31000, 29000, 33000, 36000, 34000, 39000, 42000][i],
  tahsilat: [9000, 15000, 21000, 20000, 24000, 28000, 27000, 30000, 33000, 31000, 35000, 40000][i],
  bolge: ["Marmara", "Ege", "İç Anadolu", "Akdeniz"][i % 4],
}));

/** @type {{ id: string, title: string, spec: Record<string, unknown> }[]} */
export const PRESETS = [
  {
    id: "bar",
    title: "Sütun grafik",
    spec: {
      type: "chart",
      chart: "bar",
      title: "Satış Analizi",
      data: [
        { month: "Ocak", sales: 12000 },
        { month: "Şubat", sales: 18000 },
        { month: "Mart", sales: 25000 },
      ],
      xField: "month",
      yField: "sales",
    },
  },
  {
    id: "line",
    title: "Çizgi grafik (iki seri)",
    spec: {
      type: "chart",
      chart: "line",
      title: "Satış ve tahsilat",
      data: SALES,
      xField: "ay",
      yFields: ["satis", "tahsilat"],
      smooth: true,
      format: "currency",
      height: 300,
    },
  },
  {
    id: "donut",
    title: "Halka grafik (gruplama)",
    spec: {
      type: "chart",
      chart: "donut",
      title: "Bölgeye göre satış",
      data: SALES,
      groupBy: "bolge",
      aggregates: [{ field: "satis", fn: "sum", as: "satis" }],
      nameField: "bolge",
      valueField: "satis",
      height: 300,
    },
  },
  {
    id: "table",
    title: "DataGrid",
    spec: {
      type: "table",
      title: "Aylık satışlar",
      data: SALES,
      columns: [
        { field: "ay", header: "Ay" },
        { field: "bolge", header: "Bölge" },
        { field: "satis", header: "Satış", type: "number", format: "currency", aggregate: "sum" },
        {
          field: "tahsilat",
          header: "Tahsilat",
          type: "number",
          format: "currency",
          aggregate: "sum",
        },
      ],
      computed: [{ field: "fark", expr: "satis - tahsilat" }],
      searchable: true,
      showTotals: true,
      pagination: true,
      pageSize: 6,
    },
  },
  {
    id: "kpis",
    title: "KPI satırı",
    spec: {
      type: "row",
      data: SALES,
      components: [
        { type: "stat", label: "Toplam satış", field: "satis", fn: "sum", format: "currency" },
        {
          type: "stat",
          label: "Toplam tahsilat",
          field: "tahsilat",
          fn: "sum",
          format: "currency",
        },
        {
          type: "stat",
          label: "Açık bakiye",
          expr: "sum(rows, 'satis') - sum(rows, 'tahsilat')",
          format: "currency",
        },
        { type: "stat", label: "Ay sayısı", fn: "count" },
      ],
    },
  },
  {
    id: "report",
    title: "Rapor",
    spec: {
      type: "report",
      title: "Aylık Satış Raporu",
      subtitle: "2026",
      data: SALES,
      company: { name: "Örnek A.Ş." },
      page: { size: "A4", orientation: "portrait" },
      components: [
        { type: "text", text: "Bu rapor {{ count }} aylık veriden hazırlanmıştır." },
        {
          type: "row",
          components: [
            { type: "stat", label: "Satış", field: "satis", fn: "sum", format: "currency" },
            { type: "stat", label: "Tahsilat", field: "tahsilat", fn: "sum", format: "currency" },
          ],
        },
        {
          type: "chart",
          chart: "bar",
          xField: "ay",
          yField: "satis",
          height: 220,
          sectionTitle: "Aylık satış",
        },
        {
          type: "table",
          sectionTitle: "Ayrıntı",
          columns: [
            { field: "ay", header: "Ay" },
            {
              field: "satis",
              header: "Satış",
              type: "number",
              format: "currency",
              aggregate: "sum",
            },
          ],
        },
      ],
    },
  },
  {
    id: "dashboard",
    title: "Dashboard",
    spec: {
      type: "dashboard",
      title: "Satış panosu",
      data: SALES,
      columns: 12,
      rowHeight: 48,
      filters: [{ field: "bolge", label: "Bölge", type: "select" }],
      widgets: [
        {
          id: "k1",
          x: 0,
          y: 0,
          w: 4,
          h: 2,
          component: {
            type: "stat",
            label: "Satış",
            field: "satis",
            fn: "sum",
            format: "currency",
          },
        },
        {
          id: "k2",
          x: 4,
          y: 0,
          w: 4,
          h: 2,
          component: {
            type: "stat",
            label: "Tahsilat",
            field: "tahsilat",
            fn: "sum",
            format: "currency",
          },
        },
        {
          id: "k3",
          x: 8,
          y: 0,
          w: 4,
          h: 2,
          component: { type: "stat", label: "Kayıt", fn: "count" },
        },
        {
          id: "c1",
          x: 0,
          y: 2,
          w: 8,
          h: 5,
          title: "Aylık",
          component: { type: "chart", chart: "area", xField: "ay", yFields: ["satis", "tahsilat"] },
        },
        {
          id: "c2",
          x: 8,
          y: 2,
          w: 4,
          h: 5,
          title: "Bölge",
          component: {
            type: "chart",
            chart: "donut",
            groupBy: "bolge",
            aggregates: [{ field: "satis", fn: "sum", as: "satis" }],
            nameField: "bolge",
            valueField: "satis",
          },
        },
      ],
    },
  },
  {
    id: "map",
    title: "Harita",
    spec: {
      type: "map",
      title: "Şubeler",
      height: 320,
      data: [
        { sube: "İstanbul", lat: 41.01, lng: 28.98, ciro: 42000 },
        { sube: "Ankara", lat: 39.93, lng: 32.86, ciro: 25000 },
        { sube: "İzmir", lat: 38.42, lng: 27.14, ciro: 18000 },
        { sube: "Antalya", lat: 36.9, lng: 30.7, ciro: 12000 },
      ],
      latField: "lat",
      lngField: "lng",
      labelField: "sube",
      valueField: "ciro",
      format: "currency",
    },
  },
];

/** @param {string} id */
export function presetById(id) {
  return PRESETS.find((p) => p.id === id);
}
