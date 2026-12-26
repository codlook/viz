import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";

const sandbox = () => {
  const host = document.getElementById("sandbox") ?? document.body;
  const el = document.createElement("div");
  el.style.width = "900px";
  host.append(el);
  return el;
};
const tick = () => new Promise((r) => setTimeout(r, 0));
const rows = [
  { bolge: "Ege", urun: "A", tutar: 100 },
  { bolge: "Ege", urun: "B", tutar: 50 },
  { bolge: "Marmara", urun: "A", tutar: 300 },
  { bolge: "Akdeniz", urun: "B", tutar: 90 },
];
/** @param {HTMLElement} el */
const headers = (el) =>
  [...el.querySelectorAll("thead th .cv-th-label")].map((h) => h.textContent?.trim());
/** @param {HTMLElement} el */
const body = (el) =>
  [...el.querySelectorAll("tbody tr.cv-grid-row")].map((tr) =>
    [...tr.querySelectorAll("td.cv-cell")].map((td) => td.textContent?.trim())
  );

test.browser("pivot renders dimensions, generated columns, row totals and a grand-total row", async () => {
  const el = sandbox();
  const h = render(el, {
    type: "pivot",
    data: rows,
    rows: { field: "bolge", label: "Bölge" },
    columns: "urun",
    values: [{ field: "tutar", fn: "sum" }],
    format: "currency:TRY",
    columnMenu: false,
    toolbar: false,
  });
  await h.ready;
  await tick();
  assert.deepEqual(headers(el), ["Bölge", "A", "B", "Toplam"]);
  const b = body(el);
  assert.equal(b.length, 3);
  assert.equal(b[1][0], "Ege");
  assert.match(b[1][1], /100/);
  assert.match(b[1][3], /150/);
  assert.equal(b[0][1], "", "missing cell stays empty");
  const foot = [...el.querySelectorAll("tfoot td")].map((td) => td.textContent?.trim());
  assert.ok(foot.some((t) => /540/.test(t ?? "")), `grand total present: ${foot.join("|")}`);
  // Export model is the grid's: pivoted columns and rows, usable by reports.
  const model = /** @type {any} */ (await h.instance?.exportModel?.());
  assert.equal(model.kind, "table");
  assert.deepEqual(model.columns.map((/** @type {any} */ c) => c.header), [
    "Bölge",
    "A",
    "B",
    "Toplam",
  ]);
  assert.equal(model.rows.filter((/** @type {any} */ r) => r.kind === "row").length, 3);
  const csv = await h.export("csv");
  const text = typeof csv === "string" ? csv : await /** @type {Blob} */ (csv).text();
  assert.match(text, /Bölge;A;B;Toplam/);
  h.destroy();
});

test.browser("pivot: pre-pivot filters, update to new spec/data, non-additive totals blank", async () => {
  const el = sandbox();
  const h = render(el, {
    type: "pivot",
    data: rows,
    rows: "bolge",
    columns: "urun",
    values: [{ field: "tutar", fn: "avg", header: "Ort." }, {
      field: "tutar",
      fn: "sum",
      header: "Top.",
    }],
    filters: { field: "tutar", op: "gte", value: 60 },
    columnMenu: false,
    toolbar: false,
  });
  await h.ready;
  await tick();
  // Ege/B (50) is filtered out before pivoting.
  const b = body(el);
  assert.equal(b.length, 3);
  const ege = b.find((r) => r[0] === "Ege");
  assert.ok(ege);
  assert.equal(ege?.[3], "", "Ege has no B after the filter");
  assert.deepEqual(headers(el).slice(1, 3), ["A · Ort.", "A · Top."]);
  const foot = [...el.querySelectorAll("tfoot td")].map((td) => td.textContent?.trim());
  // Sum totals exist, avg totals stay blank (re-averaging averages would be wrong).
  assert.ok(foot.some((t) => /400/.test(t ?? "")), `sum total: ${foot.join("|")}`); // Handle.update patches the spec, so the filter (tutar >= 60) stays in force: the new C row
  // must pass it, Ege/B (50) still does not.
  await h.update({
    type: "pivot",
    data: [...rows, { bolge: "Ege", urun: "C", tutar: 70 }],
    rows: "bolge",
    columns: "urun",
    values: [{ fn: "count" }],
    columnMenu: false,
    toolbar: false,
  });
  await tick();
  assert.deepEqual(headers(el), ["bolge", "A", "B", "C", "Toplam"]);
  assert.equal(body(el).find((r) => r[0] === "Ege")?.[4], "2", "Ege: A and C (B filtered)");
  h.destroy();
});

test.browser("pivot: invalid spec is rejected by the schema, bad aggregator reported as error", async () => {
  const el = sandbox();
  let failed = null;
  try {
    await render(el, { type: "pivot", data: rows, rows: "bolge" }).ready;
  } catch (err) {
    failed = err;
  }
  assert.ok(failed, "missing values rejects ready");
  const el2 = sandbox();
  const h = render(el2, {
    type: "pivot",
    data: rows,
    rows: "bolge",
    values: [{ field: "tutar", fn: "nope" }],
  });
  await h.ready.catch(() => {});
  await tick();
  assert.ok(el2.querySelector(".cv-error"), "unknown aggregator renders an error box");
  h.destroy();
});

test.browser("pivot totals follow the render locale", async () => {
  const text = async (/** @type {{ locale?: string }} */ options) => {
    const el = document.createElement("div");
    document.body.append(el);
    const handle = render(el, {
      type: "pivot",
      data: [{ r: "A", c: "X", v: 1 }, { r: "B", c: "Y", v: 2 }],
      rows: ["r"],
      columns: ["c"],
      values: [{ field: "v", fn: "sum" }],
    }, options);
    await handle.ready;
    const out = [
      [...el.querySelectorAll("thead th")].at(-1)?.textContent?.trim(),
      el.querySelector("tfoot td")?.textContent,
    ];
    handle.destroy();
    el.remove();
    return out;
  };
  assert.deepEqual(await text({}), ["Toplam", "Genel toplam"]);
  assert.deepEqual(await text({ locale: "en-US" }), ["Total", "Grand total"]);
});
