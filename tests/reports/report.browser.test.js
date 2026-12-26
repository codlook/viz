import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";
import { agingReport } from "../../src/reports/index.js";

const rows = [
  {
    date: "2026-01-05",
    doc: "F1",
    account: "Acme",
    debit: "100.10",
    credit: null,
    dueDate: "2026-01-20",
    amount: 100.1,
  },
  {
    date: "2026-01-12",
    doc: "T1",
    account: "Acme",
    debit: null,
    credit: "40.5",
    dueDate: null,
    amount: 0,
  },
  {
    date: "2026-02-10",
    doc: "F2",
    account: "Beta",
    debit: "250",
    credit: null,
    dueDate: "2026-03-01",
    amount: 250,
  },
];

const spec = {
  type: "report",
  title: "Cari Ekstre",
  subtitle: "Test raporu",
  company: { name: "Codlook VIZ A.Ş.", taxOffice: "Kadıköy", taxId: "1234567890" },
  date: "2026-12-24",
  period: { from: "2026-01-01", to: "2026-02-28" },
  currency: "TRY",
  filters: [{ field: "account", op: "in", value: ["Acme", "Beta"] }],
  footer: { left: "{{ title }}", right: "Sayfa {{ page }} / {{ pages }}" },
  watermark: "TASLAK",
  showToolbar: true,
  data: rows,
  components: [
    { type: "text", text: "Toplam {{ count }} hareket.", as: "p" },
    {
      type: "row",
      components: [
        { type: "stat", title: "Borç", field: "debit", fn: "sum", format: "currency" },
        { type: "stat", title: "Alacak", field: "credit", fn: "sum", format: "currency" },
      ],
    },
    {
      type: "table",
      sectionTitle: "Hareketler",
      pageBreak: "before",
      groupBy: [{ field: "account" }],
      showTotals: true,
      columns: [
        { field: "date", header: "Tarih", type: "date" },
        { field: "doc", header: "Belge" },
        { field: "debit", header: "Borç", type: "debit" },
        { field: "credit", header: "Alacak", type: "credit" },
      ],
    },
  ],
};

/** @returns {HTMLElement} */
function host() {
  const el = document.createElement("div");
  el.style.width = "900px";
  document.body.append(el);
  return el;
}

test.browser("report renders header band, sections, footer and exports model/html/csv", async () => {
  const el = host();
  const handle = render(el, spec);
  await handle.ready;
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(el.querySelector(".cv-rp-title")?.textContent, "Cari Ekstre");
  assert.ok(el.querySelector(".cv-rp-company")?.textContent?.includes("Kadıköy V.D. 1234567890"));
  const meta = [...el.querySelectorAll(".cv-rp-meta dd")].map((d) => d.textContent);
  assert.deepEqual(meta, [
    "24.12.2026",
    "01.01.2026 – 28.02.2026",
    "TRY",
    "account ∈ {Acme, Beta}",
  ]);
  const sections = el.querySelectorAll(".cv-rp-section");
  assert.equal(sections.length, 3);
  assert.ok(sections[2].classList.contains("cv-rp-break-before"));
  assert.equal(sections[2].querySelector("h3")?.textContent, "Hareketler");
  assert.equal(sections[0].textContent?.trim(), "Toplam 3 hareket.");
  assert.equal(el.querySelectorAll(".cv-stat").length, 2);
  assert.equal(el.querySelectorAll("tbody tr.cv-grid-row").length, 3);
  assert.equal(el.querySelector(".cv-rp-wm")?.textContent, "TASLAK");
  assert.equal(el.querySelector(".cv-rp-foot")?.textContent, "Cari EkstreSayfa 1 / 1");
  assert.equal(el.querySelectorAll(".cv-rp-toolbar button").length, 6);

  const model = JSON.parse(/** @type {string} */ (await handle.export("model")));
  assert.deepEqual(model.sections.map((/** @type {any} */ s) => s.kind), [
    "text",
    "group",
    "table",
  ]);
  assert.equal(model.sections[1].items.length, 2);
  assert.equal(model.sections[1].items[0].text, "₺350,10");
  const t = model.sections[2];
  assert.equal(t.sectionTitle, "Hareketler");
  assert.equal(t.pageBreak, "before");
  assert.deepEqual(t.rows.map((/** @type {any} */ r) => r.kind), [
    "group",
    "row",
    "row",
    "subtotal",
    "group",
    "row",
    "subtotal",
    "total",
  ]);
  assert.equal(t.rows[0].label, "account: Acme");
  assert.equal(t.rows[7].cells[2].text, "₺350,10");
  assert.equal(t.rows[1].cells[2].value, "100.10");

  const html = await (/** @type {Blob} */ (await handle.export("html"))).text();
  assert.ok(
    html.includes("<h1>Cari Ekstre</h1>") && html.includes("₺350,10") && html.includes("@page"),
  );
  const csv = await (/** @type {Blob} */ (await handle.export("csv"))).text();
  assert.ok(csv.includes("Tarih;Belge;Borç;Alacak"));
  assert.ok(csv.includes("Genel toplam;;₺350,10;₺40,50"));
  handle.destroy();
  el.remove();
});

test.browser("report exports real PDF and XLSX blobs through the vendored libraries", async () => {
  const el = host();
  const handle = render(el, { ...spec, showToolbar: false, watermark: undefined });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 50));
  const pdf = /** @type {Blob} */ (await handle.export("pdf"));
  assert.equal(pdf.type, "application/pdf");
  assert.ok(pdf.size > 5000, `pdf size ${pdf.size}`);
  const head = new TextDecoder().decode(new Uint8Array(await pdf.slice(0, 5).arrayBuffer()));
  assert.equal(head, "%PDF-");
  const xlsx = /** @type {Blob} */ (await handle.export("xlsx"));
  assert.ok(xlsx.type.includes("spreadsheetml"));
  assert.ok(xlsx.size > 3000, `xlsx size ${xlsx.size}`);
  const zipHead = new Uint8Array(await xlsx.slice(0, 2).arrayBuffer());
  assert.deepEqual([...zipHead], [0x50, 0x4b]);
  handle.destroy();
  el.remove();
});

test.browser("report with a chart section embeds the chart image and preview page geometry applies", async () => {
  const el = host();
  const handle = render(el, {
    type: "report",
    title: "Grafikli",
    date: false,
    page: { size: "A4", orientation: "landscape", preview: true, margins: 10 },
    data: rows,
    components: [
      { type: "chart", chart: "bar", xField: "account", yField: "amount", height: 200 },
      { type: "table", columns: [{ field: "doc" }, { field: "amount", type: "currency" }] },
    ],
  });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(el.classList.contains("cv-report-preview"), "preview class");
  assert.equal(el.style.width, "297mm");
  const model = JSON.parse(/** @type {string} */ (await handle.export("model")));
  assert.deepEqual(
    model.sections.map((/** @type {any} */ s) => s.kind),
    ["image", "table"],
    "spec order kept",
  );
  assert.ok(model.sections[0].dataUrl.startsWith("data:image/png;base64,"));
  assert.ok(model.sections[0].width > 100);
  const html = await (/** @type {Blob} */ (await handle.export("html"))).text();
  assert.ok(html.includes('<img class="cv-rp-chart" src="data:image/png;base64,'));
  assert.ok(html.includes("size: A4 landscape"));
  handle.destroy();
  el.remove();
});

test.browser("aging template renders bucket groups with subtotals", async () => {
  const el = host();
  const handle = render(
    el,
    agingReport({ rows: rows.filter((r) => r.dueDate), asOf: "2026-02-15" }),
  );
  await handle.ready;
  await new Promise((r) => setTimeout(r, 50));
  const groups = [...el.querySelectorAll("tr.cv-group")].map((g) => g.textContent?.trim());
  assert.equal(groups.length, 2);
  assert.ok(groups[0]?.includes("0 Vadesi gelmemiş") || groups[0]?.includes("1 1-30 gün"));
  assert.equal(el.querySelectorAll("tr.cv-subtotal").length, 2);
  assert.equal(el.querySelectorAll(".cv-stat").length, 3);
  handle.destroy();
  el.remove();
});

test.browser("report UI strings and default footer follow the render locale", async () => {
  const labels = async (/** @type {{ locale?: string }} */ options) => {
    const el = host();
    const handle = render(el, {
      type: "report",
      title: "R",
      date: "2026-01-31",
      showToolbar: true,
      parameters: [{ name: "p", required: true }],
      components: [],
    }, options);
    await handle.ready;
    const out = [
      el.querySelector("[data-format=print]")?.textContent,
      el.querySelector(".cv-rp-meta dt")?.textContent,
      el.querySelector(".cv-rp-params-missing")?.textContent,
      JSON.parse(/** @type {string} */ (await handle.export("model"))).footer.right,
    ];
    handle.destroy();
    el.remove();
    return out;
  };
  assert.deepEqual(await labels({}), [
    "Yazdır",
    "Rapor tarihi",
    "Raporu görmek için zorunlu parametreleri girin: p",
    "Sayfa {{ page }} / {{ pages }}",
  ]);
  assert.deepEqual(await labels({ locale: "en-US" }), [
    "Print",
    "Report date",
    "Enter the required parameters to view the report: p",
    "Page {{ page }} / {{ pages }}",
  ]);
});
