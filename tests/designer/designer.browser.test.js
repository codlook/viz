import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";

const SALES = [
  { bolge: "Ege", kanal: "Web", tarih: "2026-01-10", tutar: 100, adet: 2 },
  { bolge: "Ege", kanal: "Bayi", tarih: "2026-02-10", tutar: 200, adet: 1 },
  { bolge: "Marmara", kanal: "Web", tarih: "2026-02-15", tutar: 300, adet: 5 },
  { bolge: "Marmara", kanal: "Mağaza", tarih: "2026-03-01", tutar: 400, adet: 3 },
  { bolge: "Akdeniz", kanal: "Web", tarih: "2026-03-20", tutar: 500, adet: 4 },
];

const reportDoc = () => ({
  type: "report",
  title: "Test raporu",
  components: [
    { type: "text", text: "Giriş" },
    {
      type: "row",
      components: [{ type: "stat", label: "Toplam", field: "tutar", fn: "sum" }, {
        type: "chart",
        chart: "bar",
        xField: "bolge",
        yField: "tutar",
        height: 160,
        animation: false,
      }],
    },
    { type: "table", columns: [{ field: "bolge" }, { field: "tutar", type: "number" }] },
  ],
});

function host() {
  const el = document.createElement("div");
  el.style.width = "1300px";
  document.body.append(el);
  return el;
}
const tick = (/** @type {number} */ ms = 40) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {EventTarget} target
 * @param {string} type
 * @param {number} x
 * @param {number} y
 */
function pointer(target, type, x, y) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      button: 0,
      buttons: type === "pointerup" ? 0 : 1,
    }),
  );
}
/** @param {Element} el */
function center(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

test.browser("designer: report canvas, palette click, property edits, undo/redo, export", async () => {
  const el = host();
  const h = render(el, { type: "designer", document: reportDoc(), data: SALES, height: 720 }, {
    theme: "light",
  });
  await h.ready;
  await tick(80);
  const inst = /** @type {any} */ (h.instance);
  assert.ok(el.classList.contains("cv-designer"), "designer root");
  assert.equal(el.querySelectorAll(".lcd-block").length, 5, "one block per node (nested included)");
  assert.ok(el.querySelectorAll(".lcd-item").length >= 10, "palette has entries");
  assert.ok(
    el.querySelector('.lcd-block[data-path=\'["components",1,"components",1]\'] .cv-chart'),
    "chart leaf rendered through render()",
  );
  // palette click → appended to root
  const statItem = /** @type {HTMLElement} */ (el.querySelector('.lcd-item[data-entry="stat"]'));
  const c = center(statItem);
  pointer(statItem, "pointerdown", c.x, c.y);
  pointer(document, "pointerup", c.x, c.y);
  await tick();
  let doc = inst.getDocument();
  assert.equal(doc.components.length, 4);
  assert.equal(doc.components[3].type, "stat");
  assert.equal(
    doc.components[3].field,
    "tutar",
    "library entry picked the measure from sample data",
  );
  assert.deepEqual(inst.getSelection(), ["components", 3], "new node selected");
  // properties: title input → document (coalesced history)
  const props = /** @type {HTMLElement} */ (el.querySelector(".lcd-props"));
  const titleInput =
    /** @type {HTMLInputElement} */ (props.querySelector('.lcd-field[data-key="title"] input'));
  assert.ok(titleInput, "title field present");
  titleInput.value = "Yeni";
  titleInput.dispatchEvent(new Event("input", { bubbles: true }));
  titleInput.value = "Yeni KPI";
  titleInput.dispatchEvent(new Event("input", { bubbles: true }));
  await tick();
  doc = inst.getDocument();
  assert.equal(doc.components[3].title, "Yeni KPI");
  const fieldSel = /** @type {HTMLSelectElement} */ (el.querySelector(
    '.lcd-props .lcd-field[data-key="field"] select',
  ));
  assert.ok(
    [...fieldSel.options].some((o) => o.value === "adet"),
    "field picker lists sample fields",
  );
  fieldSel.value = "adet";
  fieldSel.dispatchEvent(new Event("change", { bubbles: true }));
  await tick();
  assert.equal(inst.getDocument().components[3].field, "adet");
  // undo collapses the typing into one step
  assert.ok(inst.undo(), "undo field");
  assert.ok(inst.undo(), "undo title");
  await tick();
  assert.equal(inst.getDocument().components[3].title, undefined);
  assert.ok(inst.undo(), "undo add");
  await tick();
  assert.equal(inst.getDocument().components.length, 3);
  assert.ok(inst.redo());
  await tick();
  assert.equal(inst.getDocument().components.length, 4);
  // export
  const json = await h.export("json");
  assert.deepEqual(JSON.parse(/** @type {string} */ (json)), inst.getDocument());
  const noData = JSON.parse(await inst.export("json", { includeData: false }));
  assert.equal(noData.data, undefined);
  // outline lists nodes
  /** @type {HTMLElement} */ (el.querySelector('.lcd-tabs button[data-tab="outline"]')).click();
  assert.equal(el.querySelectorAll(".lcd-tree li").length, 7);
  // status shows valid
  assert.match(el.querySelector(".lcd-status")?.textContent ?? "", /Geçerli spec/);
  h.destroy();
  el.remove();
});

test.browser("designer: drag from palette into a row and move blocks between containers", async () => {
  const el = host();
  const h = render(el, { type: "designer", document: reportDoc(), data: SALES, height: 720 });
  await h.ready;
  await tick(80);
  const inst = /** @type {any} */ (h.instance);
  el.scrollIntoView();
  const item = /** @type {HTMLElement} */ (el.querySelector('.lcd-item[data-entry="paragraph"]'));
  const start = center(item);
  pointer(item, "pointerdown", start.x, start.y);
  pointer(document, "pointermove", start.x + 10, start.y + 10);
  assert.ok(el.classList.contains("lcd-dragging"), "drag state");
  const zone = /** @type {HTMLElement} */ (el.querySelector(
    '.lcd-drop[data-parent=\'["components",1]\'][data-index="1"]',
  ));
  zone.scrollIntoView({ block: "center" });
  const z = center(zone);
  pointer(document, "pointermove", z.x, z.y);
  assert.ok(zone.classList.contains("lcd-drop-active"), "drop zone highlighted under pointer");
  pointer(document, "pointerup", z.x, z.y);
  await tick();
  let doc = inst.getDocument();
  assert.deepEqual(doc.components[1].components.map((/** @type {any} */ c) => c.type), [
    "stat",
    "text",
    "chart",
  ]);
  assert.equal(el.querySelector(".lcd-ghost"), null, "ghost removed");
  // move the table (last root child) to the top via its grip
  const grip = /** @type {HTMLElement} */ (el.querySelector(
    ".lcd-block[data-path='[\"components\",2]'] > .lcd-block-head .lcd-grip",
  ));
  const g = center(grip);
  pointer(grip, "pointerdown", g.x, g.y);
  pointer(document, "pointermove", g.x + 12, g.y + 12);
  const top =
    /** @type {HTMLElement} */ (el.querySelector('.lcd-drop[data-parent="[]"][data-index="0"]'));
  const t = center(top);
  pointer(document, "pointermove", t.x, t.y);
  pointer(document, "pointerup", t.x, t.y);
  await tick();
  doc = inst.getDocument();
  assert.deepEqual(doc.components.map((/** @type {any} */ c) => c.type), ["table", "text", "row"]);
  assert.deepEqual(inst.getSelection(), ["components", 0]);
  // a block cannot be dropped into itself
  const rowGrip = /** @type {HTMLElement} */ (el.querySelector(
    ".lcd-block[data-path='[\"components\",2]'] > .lcd-block-head .lcd-grip",
  ));
  const rg = center(rowGrip);
  pointer(rowGrip, "pointerdown", rg.x, rg.y);
  pointer(document, "pointermove", rg.x + 12, rg.y + 12);
  const inner = /** @type {HTMLElement} */ (el.querySelector(
    '.lcd-drop[data-parent=\'["components",2]\'][data-index="0"]',
  ));
  inner.scrollIntoView({ block: "center" });
  const ic = center(inner);
  pointer(document, "pointermove", ic.x, ic.y);
  pointer(document, "pointerup", ic.x, ic.y);
  await tick();
  assert.deepEqual(inst.getDocument().components.map((/** @type {any} */ c) => c.type), [
    "table",
    "text",
    "row",
  ], "self-drop ignored");
  // block action buttons: duplicate and delete
  /** @type {HTMLElement} */ (el.querySelector(
    '.lcd-block[data-path=\'["components",1]\'] [data-act="dup"]',
  )).click();
  await tick();
  assert.equal(inst.getDocument().components.length, 4);
  /** @type {HTMLElement} */ (el.querySelector(
    '.lcd-block[data-path=\'["components",2]\'] [data-act="del"]',
  )).click();
  await tick();
  assert.equal(inst.getDocument().components.length, 3);
  h.destroy();
  el.remove();
});

test.browser("designer: dashboard canvas, layout sync, JSON mode, templates and preview", async () => {
  const el = host();
  const dash = {
    type: "dashboard",
    title: "Pano",
    columns: 12,
    rowHeight: 40,
    widgets: [
      {
        id: "a",
        x: 0,
        y: 0,
        w: 3,
        h: 2,
        component: { type: "stat", label: "Toplam", field: "tutar", fn: "sum" },
      },
      {
        id: "b",
        x: 3,
        y: 0,
        w: 6,
        h: 3,
        component: {
          type: "chart",
          chart: "bar",
          xField: "bolge",
          yField: "tutar",
          animation: false,
        },
      },
    ],
  };
  const h = render(el, { type: "designer", document: dash, data: SALES, height: 720 });
  await h.ready;
  await tick(120);
  const inst = /** @type {any} */ (h.instance);
  assert.ok(el.querySelector(".lcd-dash-target.cv-dashboard"), "dashboard rendered on canvas");
  assert.equal(el.querySelectorAll(".lcd-dash-target .cv-widget").length, 2);
  assert.ok(
    el.querySelector(".lcd-dash-target .cv-widget-handle:not([hidden])"),
    "dashboard is in edit mode",
  );
  // selecting a widget through the canvas
  const widgetEl = /** @type {HTMLElement} */ (el.querySelector(
    '.lcd-dash-target [data-widget="b"] .cv-widget-head',
  ));
  pointer(widgetEl, "pointerdown", 0, 0);
  await tick();
  assert.deepEqual(inst.getSelection(), ["widgets", 1]);
  const wInput =
    /** @type {HTMLInputElement} */ (el.querySelector('.lcd-props .lcd-field[data-key="w"] input'));
  assert.equal(wInput.value, "6");
  wInput.value = "4";
  wInput.dispatchEvent(new Event("change", { bubbles: true }));
  await tick(120);
  assert.equal(inst.getDocument().widgets[1].w, 4);
  assert.equal(inst.getDocument().widgets[1].component.chart, "bar", "component untouched");
  const chartSel = /** @type {HTMLSelectElement} */ (el.querySelector(
    '.lcd-props .lcd-field[data-key="chart"] select',
  ));
  chartSel.value = "line";
  chartSel.dispatchEvent(new Event("change", { bubbles: true }));
  await tick(120);
  assert.equal(
    inst.getDocument().widgets[1].component.chart,
    "line",
    "widget component edited via its own path",
  );
  // layout event from the dashboard writes positions back without re-render
  const target = el.querySelector(".lcd-dash-target.cv-dashboard");
  inst.dashHandle.ctx.events.emit("layout", {
    layout: [{ id: "a", x: 6, y: 0, w: 3, h: 2 }, { id: "b", x: 0, y: 0, w: 4, h: 3 }],
    reason: "move",
  });
  await tick();
  assert.equal(inst.getDocument().widgets[0].x, 6);
  assert.equal(
    el.querySelector(".lcd-dash-target.cv-dashboard"),
    target,
    "canvas kept across layout sync",
  );
  // palette click adds a widget
  const item = /** @type {HTMLElement} */ (el.querySelector('.lcd-item[data-entry="table"]'));
  const c = center(item);
  pointer(item, "pointerdown", c.x, c.y);
  pointer(document, "pointerup", c.x, c.y);
  await tick(120);
  const w = inst.getDocument().widgets[2];
  assert.equal(w.component.type, "table");
  assert.deepEqual([w.w, w.h], [12, 6]);
  assert.equal(w.component.columns.length, 5, "columns generated from sample fields");
  assert.equal(el.querySelectorAll(".lcd-dash-target .cv-widget").length, 3);
  // JSON mode
  inst.setMode("json");
  const ta = /** @type {HTMLTextAreaElement} */ (el.querySelector('textarea[data-role="json"]'));
  assert.ok(ta, "json editor");
  const parsed = JSON.parse(ta.value);
  assert.equal(parsed.title, "Pano");
  parsed.title = "Pano 2";
  ta.value = JSON.stringify(parsed);
  /** @type {HTMLElement} */ (el.querySelector('[data-action="apply-json"]')).click();
  await tick();
  assert.equal(inst.getDocument().title, "Pano 2");
  ta.value = "{ bozuk";
  /** @type {HTMLElement} */ (el.querySelector('[data-action="apply-json"]')).click();
  await tick();
  assert.equal(inst.getDocument().title, "Pano 2", "invalid JSON leaves the document alone");
  assert.match(el.querySelector(".lcd-json-msg")?.textContent ?? "", /JSON|Unexpected|token/i);
  ta.value = JSON.stringify({ type: "chart", data: "nope" });
  /** @type {HTMLElement} */ (el.querySelector('[data-action="apply-json"]')).click();
  await tick();
  assert.equal(inst.getDocument().title, "Pano 2", "schema-invalid JSON rejected");
  // preview mode renders the real dashboard (not editable)
  ta.value = JSON.stringify(parsed);
  inst.setMode("preview");
  await tick(120);
  assert.ok(el.querySelector(".lcd-preview.cv-dashboard"));
  assert.equal(
    el.querySelector(".lcd-preview .cv-widget-handle:not([hidden])"),
    null,
    "preview is not editable",
  );
  inst.setMode("design");
  await tick(120);
  // template replaces the document and keeps sample data
  inst.applyTemplate("kpi-dashboard");
  await tick(150);
  const doc = inst.getDocument();
  assert.equal(doc.widgets.length, 7);
  assert.equal(doc.widgets[0].component.field, "tutar");
  assert.equal(el.querySelectorAll(".lcd-dash-target .cv-widget").length, 7);
  h.destroy();
  el.remove();
});

test.browser("designer: filter builder, column editor, datasource picker, storage persistence", async () => {
  localStorage.removeItem("codlook-viz:designer:test-doc");
  const el = host();
  const h = render(el, {
    type: "designer",
    document: reportDoc(),
    data: SALES,
    height: 720,
    storage: { key: "test-doc" },
  });
  await h.ready;
  await tick(80);
  const inst = /** @type {any} */ (h.instance);
  inst.select(["components", 2]);
  await tick();
  // filter builder
  /** @type {HTMLElement} */ (el.querySelector('.lcd-props [data-action="add-filter"]')).click();
  await tick();
  let table = inst.getDocument().components[2];
  assert.deepEqual(table.filters, { field: "bolge", op: "eq", value: "" });
  const opSel = /** @type {HTMLSelectElement} */ (el.querySelector(
    ".lcd-props .lcd-filter-row select:nth-of-type(2)",
  ));
  opSel.value = "gte";
  opSel.dispatchEvent(new Event("change", { bubbles: true }));
  await tick();
  const fieldSel =
    /** @type {HTMLSelectElement} */ (el.querySelector(".lcd-props .lcd-filter-row select"));
  fieldSel.value = "tutar";
  fieldSel.dispatchEvent(new Event("change", { bubbles: true }));
  await tick();
  const valIn = /** @type {HTMLInputElement} */ (el.querySelector(
    '.lcd-props .lcd-filter-row input[type="text"]',
  ));
  valIn.value = "250";
  valIn.dispatchEvent(new Event("change", { bubbles: true }));
  await tick(80);
  table = inst.getDocument().components[2];
  assert.deepEqual(table.filters, { field: "tutar", op: "gte", value: 250 });
  const rows =
    el.querySelectorAll(".lcd-block[data-path='[\"components\",2]'] table.cv-grid tbody tr").length;
  assert.equal(rows, 3, "canvas table reflects the filter");
  // sort builder
  /** @type {HTMLElement} */ (el.querySelector('.lcd-props [data-action="add-sort"]')).click();
  await tick();
  assert.deepEqual(inst.getDocument().components[2].sort, { field: "bolge", dir: "asc" });
  // column editor: generate from fields, then edit a header
  /** @type {HTMLElement} */ (el.querySelector('.lcd-props [data-action="auto-columns"]')).click();
  await tick();
  table = inst.getDocument().components[2];
  assert.equal(table.columns.length, 5);
  assert.equal(table.columns[3].type, "number");
  const headerIn = /** @type {HTMLInputElement} */ (el.querySelector(
    ".lcd-props .lcd-list-item .lcd-list-grid .lcd-field:nth-child(2) input",
  ));
  headerIn.value = "Bölge";
  headerIn.dispatchEvent(new Event("change", { bubbles: true }));
  await tick();
  assert.equal(inst.getDocument().components[2].columns[0].header, "Bölge");
  // datasource picker with a named static source
  inst.setDatasource("ozet", { type: "static", data: [{ k: "x", v: 1 }, { k: "y", v: 2 }] });
  await tick();
  inst.select(["components", 1, "components", 0]);
  await tick();
  const dsSel = /** @type {HTMLSelectElement} */ (el.querySelector(
    '.lcd-props .lcd-field[data-key="datasource"] select',
  ));
  assert.ok([...dsSel.options].some((o) => o.value === "ozet"));
  dsSel.value = "ozet";
  dsSel.dispatchEvent(new Event("change", { bubbles: true }));
  await tick(120);
  assert.equal(inst.getDocument().components[1].components[0].datasource, "ozet");
  const statFieldSel = /** @type {HTMLSelectElement} */ (el.querySelector(
    '.lcd-props .lcd-field[data-key="field"] select',
  ));
  assert.ok(
    [...statFieldSel.options].some((o) => o.value === "v"),
    "fields come from the named source sample",
  );
  // sample data loaded from text replaces document data
  inst.loadSampleText("bolge;tutar\nX;1\nY;2\n");
  await tick(80);
  assert.equal(inst.getDocument().data.length, 2);
  // storage: a new designer on the same key restores the draft
  const saved = JSON.parse(localStorage.getItem("codlook-viz:designer:test-doc") ?? "{}");
  assert.equal(saved.document.components[2].columns[0].header, "Bölge");
  h.destroy();
  const el2 = host();
  const h2 = render(el2, {
    type: "designer",
    document: reportDoc(),
    data: SALES,
    height: 720,
    storage: { key: "test-doc" },
  });
  await h2.ready;
  await tick(80);
  const inst2 = /** @type {any} */ (h2.instance);
  assert.equal(inst2.getDocument().components[2].columns[0].header, "Bölge", "draft restored");
  /** @type {HTMLElement} */ (el2.querySelector('[data-action="reset"]')).click();
  await tick(80);
  assert.equal(
    inst2.getDocument().components[2].columns.length,
    2,
    "reset returns to the initial document",
  );
  assert.equal(
    localStorage.getItem("codlook-viz:designer:test-doc") === null ||
      JSON.parse(localStorage.getItem("codlook-viz:designer:test-doc") ?? "{}").document
          .components[2]
          .columns.length === 2,
    true,
  );
  // keyboard: Delete removes the selection, Ctrl+Z restores
  inst2.select(["components", 0]);
  el2.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
  );
  await tick();
  assert.equal(inst2.getDocument().components.length, 2);
  el2.dispatchEvent(
    new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true }),
  );
  await tick();
  assert.equal(inst2.getDocument().components.length, 3);
  h2.destroy();
  el.remove();
  el2.remove();
  localStorage.removeItem("codlook-viz:designer:test-doc");
});

test.browser("designer: handle.update (theme switch) keeps the shell and the document", async () => {
  const el = host();
  const h = render(el, { type: "designer", document: reportDoc(), data: SALES, height: 600 }, {
    theme: "light",
  });
  await h.ready;
  await tick(50);
  const before = el.querySelectorAll(".lcd-block").length;
  assert.ok(before > 0 && el.querySelector(".lcd-toolbar"), "shell rendered");
  await h.update({ theme: "dark" });
  await tick(50);
  assert.equal(el.getAttribute("data-cv-theme"), "dark");
  assert.ok(el.querySelector(".lcd-toolbar"), "toolbar survives update");
  assert.ok(el.querySelector(".lcd-palette, .lcd-side, .lcd-main"), "main area survives update");
  assert.equal(el.querySelectorAll(".lcd-block").length, before, "document blocks unchanged");
  h.destroy();
});

test.browser("designer: UI strings follow the render locale, Turkish by default", async () => {
  /** @param {{ locale?: string }} options */
  const open = async (options) => {
    const el = host();
    const h = render(
      el,
      { type: "designer", document: reportDoc(), data: SALES, height: 600, storage: false },
      options,
    );
    await h.ready;
    await tick(80);
    const text = (/** @type {string} */ sel) => el.querySelector(sel)?.textContent ?? "";
    return { el, h, text, inst: /** @type {any} */ (h.instance) };
  };

  const en = await open({ locale: "en-US" });
  assert.equal(en.text('[data-action="undo"]'), "↶ Undo");
  assert.equal(en.text('[data-action="export"]'), "Export ▾");
  assert.equal(en.text('[data-mode="design"]'), "Design");
  assert.equal(en.text('[data-tab="outline"]'), "Outline");
  assert.equal(en.text(".lcd-right .lcd-tabs"), "Properties");
  assert.equal(en.text('.lcd-item[data-entry="table"] span:last-child'), "Table");
  assert.match(en.text('[data-template="blank-report"]'), /^Blank report/);
  assert.match(en.text(".lcd-status"), /Valid spec.*Selected: document/);
  assert.equal(en.text('.lcd-props [data-group="general"] summary'), "General");
  /** @type {HTMLElement} */ (en.el.querySelector('[data-action="bands"]')).click();
  await tick(80);
  assert.equal(en.text('[data-add="label"]'), "Label");
  assert.equal(en.text('.lcd-band[data-band="detail"] strong'), "Detail");
  assert.equal(en.inst.history.undoLabels[0], "Band layout added");
  const leftover = [...en.el.querySelectorAll("button, label, h3, h4, option, summary, .lcd-hint")]
    .map((n) => `${n.textContent} ${n.getAttribute("title") ?? ""}`)
    .filter((s) => /[çğışöüÇĞİŞÖÜ]/.test(s));
  assert.deepEqual(leftover, [], "no Turkish chrome left");
  en.h.destroy();
  en.el.remove();

  const tr = await open({});
  assert.equal(tr.text('[data-action="undo"]'), "↶ Geri al");
  assert.equal(tr.text('[data-mode="design"]'), "Tasarım");
  assert.equal(tr.text(".lcd-right .lcd-tabs"), "Özellikler");
  assert.match(tr.text(".lcd-status"), /Geçerli spec.*Seçili: belge/);
  tr.h.destroy();
  tr.el.remove();
});
