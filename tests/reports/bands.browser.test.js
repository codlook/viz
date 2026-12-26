import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";

/** @param {number} n */
const makeRows = (n) =>
  Array.from({ length: n }, (_, i) => ({
    account: i % 3 === 0 ? "Acme" : i % 3 === 1 ? "Beta" : "Gama",
    doc: `F${i + 1}`,
    amount: (i + 1) * 10,
  }));

const bands = {
  reportHeader: {
    height: 18,
    items: [
      {
        kind: "label",
        x: 0,
        y: 0,
        w: 120,
        h: 8,
        text: "{{ title }}",
        style: { fontSize: 14, bold: true },
      },
      { kind: "label", x: 0, y: 9, w: 120, h: 6, text: "{{ count }} hareket" },
    ],
  },
  pageHeader: {
    height: 8,
    background: "#f1f5f9",
    items: [
      { kind: "label", x: 0, y: 1, w: 40, h: 6, text: "Belge" },
      { kind: "label", x: 40, y: 1, w: 40, h: 6, text: "Tutar", style: { align: "right" } },
      {
        kind: "label",
        x: 80,
        y: 1,
        w: 48,
        h: 6,
        text: "Sayfa {{ page }} / {{ pages }}",
        style: { align: "right" },
      },
      { kind: "line", x: 0, y: 7.5, w: 128, h: 0 },
    ],
  },
  groups: [{
    field: "account",
    header: {
      height: 7,
      items: [{
        kind: "field",
        x: 0,
        y: 0,
        w: 80,
        h: 6,
        field: "group.keyText",
        style: { bold: true },
      }],
    },
    footer: {
      height: 7,
      items: [
        { kind: "label", x: 0, y: 0, w: 40, h: 6, text: "Ara toplam" },
        {
          kind: "field",
          x: 40,
          y: 0,
          w: 40,
          h: 6,
          expr: "sum(group.rows, 'amount')",
          format: "currency",
        },
      ],
    },
  }],
  detail: {
    height: 6,
    items: [
      { kind: "field", x: 0, y: 0, w: 40, h: 6, field: "doc" },
      { kind: "field", x: 40, y: 0, w: 40, h: 6, field: "amount", format: "currency" },
    ],
  },
  pageFooter: {
    height: 8,
    items: [{ kind: "label", x: 0, y: 1, w: 100, h: 6, text: "{{ date }}" }],
  },
  reportFooter: {
    height: 10,
    items: [
      { kind: "label", x: 0, y: 2, w: 40, h: 6, text: "Genel toplam", style: { bold: true } },
      {
        kind: "field",
        x: 40,
        y: 2,
        w: 40,
        h: 6,
        field: "totals.sum_amount",
        format: "currency",
        style: { bold: true },
      },
    ],
  },
};

function host() {
  const el = document.createElement("div");
  el.style.width = "900px";
  document.body.append(el);
  return el;
}

test.browser("banded report renders paginated paper with repeated group headers and exports", async () => {
  const el = host();
  const handle = render(el, {
    type: "report",
    title: "Bantlı Rapor",
    date: "2026-01-15",
    page: { size: "A5", margins: 10 },
    aggregates: [{ field: "amount", fn: "sum" }],
    showToolbar: true,
    watermark: "TASLAK",
    bands,
    data: makeRows(60),
  });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 50));
  const pages = el.querySelectorAll(".cv-rb-page");
  assert.ok(pages.length >= 3, `pages: ${pages.length}`);
  assert.equal(pages[0].getAttribute("data-page"), "1");
  const first = /** @type {HTMLElement} */ (pages[0]);
  assert.equal(first.style.width, "148mm");
  assert.equal(first.style.height, "210mm");
  assert.ok(first.textContent?.includes("Bantlı Rapor"), "report header on page 1");
  assert.ok(first.textContent?.includes(`Sayfa 1 / ${pages.length}`), "page numbers resolved");
  assert.ok(pages[1].textContent?.includes(`Sayfa 2 / ${pages.length}`));
  assert.equal(el.querySelectorAll(".cv-rb-wm").length, pages.length, "watermark on every page");
  assert.equal(el.querySelectorAll(".cv-rb-band-pageHeader").length, pages.length);
  const detailTexts = [...el.querySelectorAll('.cv-rb-item[data-band="detail"]')].map((n) =>
    n.textContent
  );
  assert.equal(detailTexts.filter((t) => t?.startsWith("F")).length, 60, "every row drawn once");
  const last = pages[pages.length - 1];
  assert.ok(
    last.textContent?.includes("Genel toplam") && last.textContent.includes("₺18.300,00"),
    "report footer total",
  );
  assert.ok(el.querySelector('.cv-rp-toolbar button[data-format="docx"]'), "Word button present");

  const model = JSON.parse(/** @type {string} */ (await handle.export("model")));
  assert.equal(model.pages.length, pages.length);
  assert.equal(model.sections[0].kind, "table", "band table for Excel/CSV");
  assert.deepEqual(model.sections[0].columns.map((/** @type {any} */ c) => c.header), [
    "Belge",
    "Tutar",
  ]);
  assert.equal(
    model.sections[0].rows.filter((/** @type {any} */ r) => r.kind === "row").length,
    60,
  );
  assert.deepEqual(model.bandedRunning, { pageHeader: true, pageFooter: true });

  const html = await (/** @type {Blob} */ (await handle.export("html"))).text();
  assert.equal((html.match(/class="cv-rb-page"/g) ?? []).length, pages.length);
  assert.ok(html.includes("size: 148mm 210mm") && html.includes("Genel toplam"));
  const csv = await (/** @type {Blob} */ (await handle.export("csv"))).text();
  assert.ok(csv.includes("Belge;Tutar") && csv.includes("Ara toplam;₺"));
  const pdf = /** @type {Blob} */ (await handle.export("pdf"));
  assert.equal(pdf.type, "application/pdf");
  assert.ok(pdf.size > 3000, `pdf size ${pdf.size}`);
  const head = new TextDecoder().decode(new Uint8Array(await pdf.slice(0, 5).arrayBuffer()));
  assert.equal(head, "%PDF-");
  const xlsx = /** @type {Blob} */ (await handle.export("xlsx"));
  assert.ok(xlsx.size > 3000, `xlsx size ${xlsx.size}`);
  handle.destroy();
  el.remove();
});

test.browser("band component items mount per row and export as text/image", async () => {
  const el = host();
  const handle = render(el, {
    type: "report",
    title: "Bileşenli",
    date: false,
    page: { size: "A4" },
    bands: {
      reportHeader: {
        height: 50,
        items: [{
          kind: "component",
          x: 0,
          y: 0,
          w: 120,
          h: 45,
          spec: { type: "chart", chart: "bar", xField: "account", yField: "amount" },
        }],
      },
      detail: {
        height: 8,
        items: [
          { kind: "field", x: 0, y: 0, w: 30, h: 6, field: "doc" },
          {
            kind: "component",
            x: 40,
            y: 0,
            w: 60,
            h: 7,
            spec: { type: "text", text: "{{ rows[0].doc }}: {{ rows[0].amount }}" },
          },
        ],
      },
    },
    data: makeRows(3),
  });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 400));
  const slots = el.querySelectorAll(".cv-rb-slot");
  assert.equal(slots.length, 4, "chart + 3 detail components");
  assert.ok(el.querySelector(".cv-rb-slot canvas"), "chart mounted in the header band");
  const texts = [...el.querySelectorAll(".cv-rb-slot p")].map((n) => n.textContent?.trim());
  assert.deepEqual(texts, ["F1: 10", "F2: 20", "F3: 30"]);
  const model = JSON.parse(/** @type {string} */ (await handle.export("model")));
  const kinds = model.pages[0].items.map((/** @type {any} */ i) => i.kind);
  assert.ok(kinds.includes("image"), "chart exported as image item");
  assert.equal(
    kinds.filter((/** @type {string} */ k) => k === "component").length,
    0,
    "no unresolved component items",
  );
  assert.ok(model.pages[0].items.some((/** @type {any} */ i) => i.text === "F2: 20"));
  const html = await (/** @type {Blob} */ (await handle.export("html"))).text();
  assert.ok(html.includes('<img src="data:image/png;base64,'), "chart image in HTML export");
  handle.destroy();
  el.remove();
});

test.browser("report parameters: required gate, form apply, header summary and handle.setParams", async () => {
  const el = host();
  /** @type {unknown[]} */
  const errors = [];
  const handle = render(el, {
    type: "report",
    title: "Parametreli",
    date: false,
    parameters: [
      {
        name: "account",
        label: "Cari",
        type: "select",
        required: true,
        optionsFrom: { field: "account" },
      },
      { name: "min", label: "Alt sınır", type: "number", default: 0 },
      { name: "from", label: "Başlangıç", type: "date" },
    ],
    filters: [{ expr: "row.account == params.account && row.amount >= params.min" }],
    components: [{ type: "table", columns: [{ field: "doc" }, { field: "amount" }] }],
    data: makeRows(9),
  }, { onError: (e) => errors.push(e) });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(
    el.querySelector(".cv-rp-params-missing")?.textContent?.includes("Cari"),
    "required parameter gate",
  );
  assert.equal(el.querySelectorAll("tbody tr.cv-grid-row").length, 0);
  const select = /** @type {HTMLSelectElement} */ (el.querySelector('select[name="account"]'));
  assert.deepEqual([...select.options].map((o) => o.value), ["", "Acme", "Beta", "Gama"]);
  select.value = "Beta";
  select.dispatchEvent(new Event("change", { bubbles: true }));
  const min = /** @type {HTMLInputElement} */ (el.querySelector('input[name="min"]'));
  min.value = "25";
  min.dispatchEvent(new Event("change", { bubbles: true }));
  /** @type {HTMLFormElement} */ (el.querySelector("form.cv-rp-params")).requestSubmit();
  await handle.ready;
  await new Promise((r) => setTimeout(r, 80));
  const docs = [...el.querySelectorAll("tbody tr.cv-grid-row td:first-child")].map((n) =>
    n.textContent
  );
  assert.deepEqual(docs, ["F5", "F8"], "Beta rows with amount >= 25");
  const meta = el.querySelector(".cv-rp-meta")?.textContent ?? "";
  assert.ok(
    meta.includes("Cari") && meta.includes("Beta") && meta.includes("Alt sınır") &&
      meta.includes("25"),
    meta,
  );
  await handle.setParams({ account: "Acme", min: 0 });
  await new Promise((r) => setTimeout(r, 80));
  const docs2 = [...el.querySelectorAll("tbody tr.cv-grid-row td:first-child")].map((n) =>
    n.textContent
  );
  assert.deepEqual(docs2, ["F1", "F4", "F7"]);
  assert.equal(
    /** @type {HTMLSelectElement} */ (el.querySelector('select[name="account"]')).value,
    "Acme",
    "form follows setParams",
  );
  const model = JSON.parse(/** @type {string} */ (await handle.export("model")));
  assert.deepEqual(model.header.meta[0], { label: "Cari", value: "Acme" });
  assert.equal(errors.length, 0, JSON.stringify(errors));
  handle.destroy();
  el.remove();
});

test.browser("subreport embeds an inline report with mapped params and a JSON spec from a URL", async () => {
  const el = host();
  const handle = render(el, {
    type: "report",
    title: "Ana rapor",
    date: false,
    components: [
      {
        type: "subreport",
        sectionTitle: "İlk carinin hareketleri",
        params: { account: "{{ rows[0].account }}" },
        report: {
          type: "report",
          title: "Alt – {{ params.account }}",
          date: false,
          filters: [{ expr: "row.account == params.account" }],
          components: [{ type: "table", columns: [{ field: "doc" }] }],
        },
      },
      {
        type: "subreport",
        report: "/tests/reports/fixtures/subreport.json",
        params: { account: "Beta" },
      },
    ],
    data: makeRows(6),
  });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 300));
  const subs = el.querySelectorAll(".cv-subreport");
  assert.equal(subs.length, 2);
  assert.equal(subs[0].querySelector(".cv-rp-title")?.textContent, "Alt – Acme");
  assert.deepEqual(
    [...subs[0].querySelectorAll("tbody tr.cv-grid-row td:first-child")].map((n) => n.textContent),
    ["F1", "F4"],
  );
  assert.equal(subs[1].querySelector(".cv-rp-title")?.textContent, "Alt rapor – Beta");
  assert.deepEqual(
    [...subs[1].querySelectorAll("tbody tr.cv-grid-row td:first-child")].map((n) => n.textContent),
    ["F2", "F5"],
  );
  assert.ok(!subs[0].querySelector(".cv-rp-toolbar"), "embedded reports have no toolbar");
  const model = JSON.parse(/** @type {string} */ (await handle.export("model")));
  assert.deepEqual(model.sections.map((/** @type {any} */ s) => s.kind), ["group", "group"]);
  assert.equal(model.sections[0].sectionTitle, "İlk carinin hareketleri");
  assert.equal(model.sections[0].items[0].kind, "table");
  assert.equal(model.sections[0].items[0].rows.length, 2);
  const html = await (/** @type {Blob} */ (await handle.export("html"))).text();
  assert.ok(html.includes("Alt rapor – Beta") && html.includes("F5"));
  handle.destroy();
  el.remove();
});
