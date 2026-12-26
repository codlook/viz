// Playground presets: every entry is a complete spec that `render()` accepts as-is. A Deno test
// validates each one against the component schemas, so the portal never shows an unsupported spec.

import { SOURCE_LANG, translator } from "./i18n.js";

/** @typedef {{ id: string, title: string, spec: Record<string, unknown> }} Preset */

/**
 * Presets in the portal language: titles, headers, labels and sample texts follow `lang` through
 * the site dictionary (loaded by the page); field keys stay the same so the JSON stays comparable
 * between languages.
 * @param {string} [lang]
 * @returns {Preset[]}
 */
export function presets(lang = SOURCE_LANG) {
  const t = translator(lang);
  const MONTHS = [
    t("Oca"),
    t("Şub"),
    t("Mar"),
    t("Nis"),
    t("May"),
    t("Haz"),
    t("Tem"),
    t("Ağu"),
    t("Eyl"),
    t("Eki"),
    t("Kas"),
    t("Ara"),
  ];
  const REGIONS = t("Marmara,Ege,İç Anadolu,Akdeniz").split(",");
  const SALES = MONTHS.map((ay, i) => ({
    ay,
    satis: [12000, 18000, 25000, 22000, 27000, 31000, 29000, 33000, 36000, 34000, 39000, 42000][i],
    tahsilat:
      [9000, 15000, 21000, 20000, 24000, 28000, 27000, 30000, 33000, 31000, 35000, 40000][i],
    bolge: REGIONS[i % 4],
  }));
  return [
    {
      id: "bar",
      title: t("Sütun grafik"),
      spec: {
        type: "chart",
        chart: "bar",
        title: t("Satış Analizi"),
        data: [
          { month: t("Ocak"), sales: 12000 },
          { month: t("Şubat"), sales: 18000 },
          { month: t("Mart"), sales: 25000 },
        ],
        xField: "month",
        yField: "sales",
      },
    },
    {
      id: "line",
      title: t("Çizgi grafik (iki seri)"),
      spec: {
        type: "chart",
        chart: "line",
        title: t("Satış ve tahsilat"),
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
      title: t("Halka grafik (gruplama)"),
      spec: {
        type: "chart",
        chart: "donut",
        title: t("Bölgeye göre satış"),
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
        title: t("Aylık satışlar"),
        data: SALES,
        columns: [
          { field: "ay", header: t("Ay") },
          { field: "bolge", header: t("Bölge") },
          {
            field: "satis",
            header: t("Satış"),
            type: "number",
            format: "currency",
            aggregate: "sum",
          },
          {
            field: "tahsilat",
            header: t("Tahsilat"),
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
      title: t("KPI satırı"),
      spec: {
        type: "row",
        data: SALES,
        components: [
          {
            type: "stat",
            label: t("Toplam satış"),
            field: "satis",
            fn: "sum",
            format: "currency",
          },
          {
            type: "stat",
            label: t("Toplam tahsilat"),
            field: "tahsilat",
            fn: "sum",
            format: "currency",
          },
          {
            type: "stat",
            label: t("Açık bakiye"),
            expr: "sum(rows, 'satis') - sum(rows, 'tahsilat')",
            format: "currency",
          },
          { type: "stat", label: t("Ay sayısı"), fn: "count" },
        ],
      },
    },
    {
      id: "report",
      title: t("Rapor"),
      spec: {
        type: "report",
        title: t("Aylık Satış Raporu"),
        subtitle: "2026",
        data: SALES,
        company: { name: t("Örnek A.Ş.") },
        page: { size: "A4", orientation: "portrait" },
        components: [
          {
            type: "text",
            text: t("Bu rapor {{ count }} aylık veriden hazırlanmıştır."),
          },
          {
            type: "row",
            components: [
              {
                type: "stat",
                label: t("Satış"),
                field: "satis",
                fn: "sum",
                format: "currency",
              },
              {
                type: "stat",
                label: t("Tahsilat"),
                field: "tahsilat",
                fn: "sum",
                format: "currency",
              },
            ],
          },
          {
            type: "chart",
            chart: "bar",
            xField: "ay",
            yField: "satis",
            height: 220,
            sectionTitle: t("Aylık satış"),
          },
          {
            type: "table",
            sectionTitle: t("Ayrıntı"),
            columns: [
              { field: "ay", header: t("Ay") },
              {
                field: "satis",
                header: t("Satış"),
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
        title: t("Satış panosu"),
        data: SALES,
        columns: 12,
        rowHeight: 48,
        filters: [{ field: "bolge", label: t("Bölge"), type: "select" }],
        widgets: [
          {
            id: "k1",
            x: 0,
            y: 0,
            w: 4,
            h: 2,
            component: {
              type: "stat",
              label: t("Satış"),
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
              label: t("Tahsilat"),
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
            component: { type: "stat", label: t("Kayıt"), fn: "count" },
          },
          {
            id: "c1",
            x: 0,
            y: 2,
            w: 8,
            h: 5,
            title: t("Aylık"),
            component: {
              type: "chart",
              chart: "area",
              xField: "ay",
              yFields: ["satis", "tahsilat"],
            },
          },
          {
            id: "c2",
            x: 8,
            y: 2,
            w: 4,
            h: 5,
            title: t("Bölge"),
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
      title: t("Harita"),
      spec: {
        type: "map",
        title: t("Şubeler"),
        height: 320,
        data: [
          { sube: t("İstanbul"), lat: 41.01, lng: 28.98, ciro: 42000 },
          { sube: "Ankara", lat: 39.93, lng: 32.86, ciro: 25000 },
          { sube: t("İzmir"), lat: 38.42, lng: 27.14, ciro: 18000 },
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
}

/** Turkish presets; the schema test validates these. */
export const PRESETS = presets(SOURCE_LANG);

/**
 * @param {string} id
 * @param {string} [lang]
 */
export function presetById(id, lang = SOURCE_LANG) {
  return presets(lang).find((p) => p.id === id);
}
