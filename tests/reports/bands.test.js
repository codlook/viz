import { assert, test } from "../harness.js";
import {
  bandSequence,
  bandsToTable,
  itemText,
  layoutBands,
  normalizeBands,
  paginate,
  resolvePages,
  runningTotals,
} from "../../src/reports/bands.js";
import { pageGeometry } from "../../src/reports/model.js";

/** @param {number} n */
const makeRows = (n) =>
  Array.from({ length: n }, (_, i) => ({
    account: i % 3 === 0 ? "Acme" : i % 3 === 1 ? "Beta" : "Gama",
    doc: `F${i + 1}`,
    amount: (i + 1) * 10,
  }));

const bands = {
  reportHeader: {
    height: 20,
    items: [{ kind: "label", x: 0, y: 0, w: 100, h: 8, text: "{{ title }}" }],
  },
  pageHeader: {
    height: 8,
    items: [
      { kind: "label", x: 0, y: 0, w: 40, h: 6, text: "Belge" },
      { kind: "label", x: 40, y: 0, w: 40, h: 6, text: "Tutar" },
      {
        kind: "label",
        x: 120,
        y: 0,
        w: 60,
        h: 6,
        text: "Sayfa {{ page }} / {{ pages }}",
        style: { align: "right" },
      },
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
      {
        kind: "field",
        x: 80,
        y: 0,
        w: 40,
        h: 6,
        field: "running.amount",
        format: "number",
        header: "Yürüyen",
      },
    ],
  },
  pageFooter: {
    height: 8,
    items: [{ kind: "label", x: 0, y: 0, w: 100, h: 6, text: "{{ date }}" }],
  },
  reportFooter: {
    height: 10,
    items: [
      { kind: "label", x: 0, y: 0, w: 40, h: 6, text: "Genel toplam" },
      { kind: "field", x: 40, y: 0, w: 40, h: 6, field: "totals.sum_amount", format: "currency" },
    ],
  },
};

test("bands: normalizeBands fills defaults and drops invisible bands", () => {
  const b = normalizeBands({
    detail: { items: [{ field: "a", x: 1 }] },
    pageHeader: { visible: false, height: 9 },
    groups: [{ field: "x" }, { nofield: 1 }],
  });
  assert.equal(b.pageHeader, undefined);
  assert.equal(b.detail?.height, 6, "height inferred from items");
  assert.equal(b.detail?.items[0].kind, "field");
  assert.equal(b.groups.length, 1);
  assert.equal(b.groups[0].repeatHeader, true);
  assert.deepEqual(normalizeBands(undefined).groups, []);
});

test("bands: runningTotals accumulates numeric fields including numeric strings", () => {
  const r = runningTotals([{ a: 1, b: "2.5", c: "x" }, { a: 2, b: 1 }]);
  assert.deepEqual(r[0], { count: 1, a: 1, b: 2.5 });
  assert.deepEqual(r[1], { count: 2, a: 3, b: 3.5 });
});

test("bands: sequence nests group header, details and footer with scopes", () => {
  const b = normalizeBands(bands);
  const seq = bandSequence(makeRows(4), b, { aggregates: [{ field: "amount", fn: "sum" }] });
  assert.deepEqual(seq.map((s) => s.band), [
    "reportHeader",
    "groupHeader",
    "detail",
    "detail",
    "groupFooter",
    "groupHeader",
    "detail",
    "groupFooter",
    "groupHeader",
    "detail",
    "groupFooter",
    "reportFooter",
  ]);
  const acme = seq[1];
  assert.equal(/** @type {any} */ (acme.scope.group).keyText, "Acme");
  assert.equal(/** @type {any} */ (acme.scope.group).count, 2);
  assert.equal(Number(/** @type {any} */ (acme.scope.group).sum_amount), 50);
  assert.equal(seq[2].scope.index, 1);
  assert.equal(seq[3].scope.index, 4, "global index kept after grouping");
  assert.equal(/** @type {any} */ (seq[3].scope.running).amount, 100);
  assert.equal(Number(/** @type {any} */ (seq[3].scope.groupRunning).amount), 50);
});

test("bands: paginate breaks pages, repeats group headers and keeps headers with a detail", () => {
  const b = normalizeBands(bands);
  const g = pageGeometry({ size: "A5", margins: 10 }); // 210 - 20 = 190 content height
  const rows = makeRows(60);
  const seq = bandSequence(rows, b);
  const pages = paginate(seq, b, g);
  const avail = g.contentHeight - 8 - 8;
  assert.ok(pages.length > 1, "more than one page");
  for (const p of pages) {
    const bottom = Math.max(...p.bands.map((x) => (x.y ?? 0) + x.height));
    assert.ok(bottom <= avail + 1e-9, `page ${p.number} overflows: ${bottom} > ${avail}`);
    const first = p.bands[0];
    if (p.number > 1 && first.band === "groupHeader" && first.repeated) assert.equal(first.y, 0);
    const last = p.bands[p.bands.length - 1];
    assert.ok(
      !(last.band === "groupHeader" && !last.repeated),
      "no orphan group header at page bottom",
    );
  }
  const details = pages.flatMap((p) => p.bands.filter((x) => x.band === "detail"));
  assert.equal(details.length, 60, "every row placed exactly once");
  const repeated = pages.flatMap((p) => p.bands.filter((x) => x.repeated));
  assert.ok(repeated.length >= 1, "continuation pages repeat the open group header");
});

test("bands: group pageBreak before/after and keepTogether", () => {
  const b = normalizeBands({ ...bands, groups: [{ ...bands.groups[0], pageBreak: "before" }] });
  const pages = paginate(bandSequence(makeRows(6), b), b, pageGeometry({ size: "A4" }));
  assert.equal(
    pages.length,
    3,
    "each group on its own page; first group shares the report header page",
  );
  assert.equal(pages[0].bands[0].band, "reportHeader");
  const keep = normalizeBands({ ...bands, groups: [{ ...bands.groups[0], keepTogether: true }] });
  const g = pageGeometry({ size: "A5", margins: 10 });
  const kp = paginate(bandSequence(makeRows(45), keep), keep, g);
  for (const p of kp) {
    const heads = p.bands.filter((x) => x.band === "groupHeader" && !x.repeated);
    for (const h of heads) {
      const block = h.blockHeight ?? 0;
      const avail = g.contentHeight - 16;
      if (block <= avail) {
        assert.ok((h.y ?? 0) + block <= avail + 1e-9, "group that fits a page is not split");
      }
    }
  }
  const after = normalizeBands({ ...bands, groups: [{ ...bands.groups[0], pageBreak: "after" }] });
  const ap = paginate(bandSequence(makeRows(6), after), after, pageGeometry({ size: "A4" }));
  assert.equal(ap.length, 3);
  assert.equal(ap[2].bands[ap[2].bands.length - 1].band, "reportFooter", "no blank trailing page");
});

test("bands: resolvePages gives absolute mm positions, page numbers and formatted texts", () => {
  const layout = layoutBands(makeRows(5), {
    bands,
    page: { size: "A4", margins: { top: 10, left: 15, right: 10, bottom: 10 } },
    aggregates: [{ field: "amount", fn: "sum" }],
  }, { locale: "tr-TR" });
  const pages = resolvePages(layout, { title: "Test", dateText: "01.01.2026" });
  assert.equal(pages.length, 1);
  const p = pages[0];
  const title = p.items.find((i) => i.band === "reportHeader" && i.kind === "text");
  assert.equal(title?.text, "Test");
  assert.equal(title?.x, 15);
  assert.equal(title?.y, 10, "page 1: report header first (Crystal order)");
  const pageNo = p.items.find((i) => i.text?.startsWith("Sayfa"));
  assert.equal(pageNo?.text, "Sayfa 1 / 1");
  assert.ok((pageNo?.y ?? 0) > (title?.y ?? 0), "page header follows the report header on page 1");
  const amounts = p.items.filter((i) =>
    i.band === "detail" && i.style.align === "right" && String(i.text).startsWith("₺")
  );
  assert.equal(amounts.length, 5, "currency fields right aligned by default");
  const total = p.items.find((i) => i.band === "reportFooter" && String(i.text).startsWith("₺"));
  assert.equal(total?.text, "₺150,00");
  const sub = p.items.filter((i) => i.band === "groupFooter" && String(i.text).startsWith("₺")).map(
    (i) => i.text,
  );
  assert.deepEqual(sub, ["₺50,00", "₺70,00", "₺30,00"]);
  const footer = p.items.find((i) => i.band === "pageFooter");
  assert.equal(footer?.text, "01.01.2026");
  assert.equal(footer?.y, 297 - 10 - 8, "page footer anchored to the bottom margin");
  assert.equal(p.bandBoxes[0].band, "pageHeader");
});

test("bands: `when` hides items and `component` items keep a stable key", () => {
  const spec = {
    bands: {
      detail: {
        height: 10,
        items: [
          { kind: "label", x: 0, y: 0, w: 20, h: 5, text: "neg", when: "row.amount < 0" },
          {
            kind: "component",
            x: 30,
            y: 0,
            w: 40,
            h: 10,
            spec: { type: "barcode", value: "{{ row.doc }}" },
          },
        ],
      },
    },
  };
  const pages = resolvePages(
    layoutBands([{ amount: 5, doc: "A" }, { amount: -1, doc: "B" }], spec),
  );
  const texts = pages[0].items.filter((i) => i.kind === "text");
  assert.equal(texts.length, 1);
  const comps = pages[0].items.filter((i) => i.kind === "component");
  assert.deepEqual(comps.map((c) => c.key), ["1:0:1", "1:1:1"]);
});

test("bands: bandsToTable maps detail fields to columns and footers to subtotal/total rows", () => {
  const layout = layoutBands(makeRows(4), {
    bands,
    page: { size: "A4" },
    aggregates: [{ field: "amount", fn: "sum" }],
  }, { locale: "tr-TR" });
  const t = bandsToTable(layout, { title: "Tablo" });
  if (!t) throw new Error("no table");
  assert.deepEqual(t.columns.map((c) => c.header), ["Belge", "Tutar", "Yürüyen"]);
  assert.deepEqual(t.columns.map((c) => c.type), [undefined, "currency", "number"]);
  assert.deepEqual(t.rows.map((r) => r.kind), [
    "group",
    "row",
    "row",
    "subtotal",
    "group",
    "row",
    "subtotal",
    "group",
    "row",
    "subtotal",
    "total",
  ]);
  assert.equal(t.rows[0].label, "Acme");
  assert.equal(t.rows[3].cells[0].text, "Ara toplam");
  assert.equal(t.rows[3].cells[1].text, "₺50,00");
  assert.equal(t.rows[1].cells[1].value, 10);
  assert.equal(t.rows[10].cells[1].text, "₺100,00");
  assert.equal(bandsToTable(layoutBands([], { bands: {} })), null);
});

test("bands: itemText falls back through row, group aggregates, totals and scope", () => {
  const scope = {
    row: { a: 1 },
    group: { aggregates: { sum_b: 2 } },
    totals: { sum_c: 3 },
    params: { d: 4 },
  };
  assert.equal(itemText({ kind: "field", field: "a", x: 0, y: 0, w: 1, h: 1 }, scope).text, "1");
  assert.equal(
    itemText({ kind: "field", field: "sum_b", x: 0, y: 0, w: 1, h: 1 }, scope).text,
    "2",
  );
  assert.equal(
    itemText({ kind: "field", field: "sum_c", x: 0, y: 0, w: 1, h: 1 }, scope).text,
    "3",
  );
  assert.equal(
    itemText({ kind: "field", field: "params.d", x: 0, y: 0, w: 1, h: 1 }, scope).text,
    "4",
  );
  assert.equal(
    itemText({ kind: "field", field: "missing", x: 0, y: 0, w: 1, h: 1 }, scope).text,
    "",
  );
  assert.equal(
    itemText({ kind: "label", text: "x {{ row.a }}", x: 0, y: 0, w: 1, h: 1 }, scope).text,
    "x 1",
  );
});
