import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";

const SALES = [
  { bolge: "Ege", kanal: "Web", tarih: "2026-01-10", tutar: 100, adet: 2 },
  { bolge: "Ege", kanal: "Bayi", tarih: "2026-02-10", tutar: 200, adet: 1 },
  { bolge: "Marmara", kanal: "Web", tarih: "2026-02-15", tutar: 300, adet: 5 },
  { bolge: "Marmara", kanal: "Mağaza", tarih: "2026-03-01", tutar: 400, adet: 3 },
  { bolge: "Akdeniz", kanal: "Web", tarih: "2026-03-20", tutar: 500, adet: 4 },
];

function host() {
  const el = document.createElement("div");
  el.style.width = "1300px";
  el.style.height = "800px";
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
      button: 0,
      pointerId: 1,
    }),
  );
}

/**
 * Drags from (x0,y0) to (x1,y1) starting on `target` (moves and up are document-level).
 * @param {Element} target
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 */
async function drag(target, x0, y0, x1, y1) {
  pointer(target, "pointerdown", x0, y0);
  await tick(5);
  pointer(document, "pointermove", x0 + 6, y0 + 6);
  await tick(5);
  pointer(document, "pointermove", x1, y1);
  await tick(5);
  pointer(document, "pointerup", x1, y1);
  await tick(60);
}

async function designer(/** @type {Record<string, unknown>} */ document0) {
  const el = host();
  const handle = render(el, {
    type: "designer",
    document: document0,
    storage: false,
    data: SALES,
  });
  await handle.ready;
  await tick(80);
  return { el, handle };
}

test.browser("designer: Bantlar button adds a starter band layout and the editor draws every band", async () => {
  const { el, handle } = await designer({
    type: "report",
    title: "Bantlı test",
    page: { size: "A4", margins: 15 },
    components: [],
  });
  const btn = /** @type {HTMLButtonElement} */ (el.querySelector('[data-action="bands"]'));
  assert.ok(btn, "Bantlar button exists for reports");
  btn.click();
  await tick(80);
  assert.ok(btn.classList.contains("lcd-on"));
  const editor = el.querySelector(".lcd-bands");
  assert.ok(editor, "band editor mounted");
  const bands = [...el.querySelectorAll(".lcd-band:not(.lcd-band-missing)")].map((b) =>
    /** @type {HTMLElement} */ (b).dataset.band
  );
  assert.deepEqual(bands, ["reportHeader", "pageHeader", "detail", "pageFooter", "reportFooter"]);
  const detailItems = el.querySelectorAll('.lcd-band[data-band="detail"] .lcd-bi');
  assert.equal(detailItems.length, 5, "one detail field per data column");
  const json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.detail.items[3].field, "tutar");
  assert.equal(json.bands.detail.items[3].format, "number");
  assert.ok(
    json.bands.reportFooter.items.some((/** @type {any} */ i) => i.expr === "sum(rows, 'tutar')"),
  );
  // Ruler shows content-width ticks and the band label shows its height.
  assert.ok(el.querySelector(".lcd-ruler .lcd-tick")?.textContent === "0");
  assert.ok(
    el.querySelector('.lcd-band[data-band="detail"] .lcd-band-label small')?.textContent?.includes(
      "6 mm",
    ),
  );
  // Toggle off removes bands again.
  btn.click();
  await tick(60);
  assert.ok(!el.querySelector(".lcd-bands"));
  const json2 = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json2.bands, undefined);
  handle.destroy();
  el.remove();
});

test.browser("designer: band items select, drag, resize, nudge and delete; band height resizes", async () => {
  const { el, handle } = await designer({
    type: "report",
    title: "Bant etkileşim",
    page: { size: "A4", margins: 10 },
    bands: {
      pageHeader: {
        height: 10,
        items: [{ kind: "label", x: 0, y: 1, w: 40, h: 6, text: "Başlık" }],
      },
      detail: {
        height: 8,
        items: [
          { kind: "field", x: 0, y: 0, w: 40, h: 6, field: "bolge" },
          { kind: "field", x: 50, y: 0, w: 30, h: 6, field: "tutar", format: "number" },
        ],
      },
    },
    components: [],
  });
  const item = /** @type {HTMLElement} */ (el.querySelector(
    '.lcd-bi[data-path=\'["bands","detail","items",0]\']',
  ));
  assert.ok(item, "detail item rendered");
  const r = item.getBoundingClientRect();
  const zoom = r.width / 40; // px per mm
  // Click selects and shows band-item properties.
  pointer(item, "pointerdown", r.left + 4, r.top + 4);
  pointer(document, "pointerup", r.left + 4, r.top + 4);
  await tick(60);
  assert.ok(item.classList.contains("lcd-selected"));
  assert.ok(el.querySelector(".lcd-props h3")?.textContent?.includes("Alan: bolge"));
  assert.equal(
    /** @type {HTMLInputElement} */ (el.querySelector('.lcd-field[data-key="x"] input')).value,
    "0",
  );
  // Drag 20 mm right and 1 mm down.
  await drag(item, r.left + 4, r.top + 4, r.left + 4 + 20 * zoom, r.top + 4 + 1 * zoom);
  let json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.detail.items[0].x, 20);
  assert.equal(json.bands.detail.items[0].y, 1);
  // Resize via the corner handle: +10 mm wide.
  const item2 = /** @type {HTMLElement} */ (el.querySelector(
    '.lcd-bi[data-path=\'["bands","detail","items",0]\']',
  ));
  const rs = /** @type {HTMLElement} */ (item2.querySelector(".lcd-bi-rs"));
  const r2 = item2.getBoundingClientRect();
  await drag(rs, r2.right - 2, r2.bottom - 2, r2.right - 2 + 10 * zoom, r2.bottom - 2);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.detail.items[0].w, 50);
  // Keyboard nudge (ArrowRight ×2, Shift+ArrowDown = +5) then Delete.
  const editor = /** @type {HTMLElement} */ (el.querySelector(".lcd-bands"));
  editor.focus();
  editor.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  editor.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  editor.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowDown", shiftKey: true, bubbles: true }),
  );
  await tick(60);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.detail.items[0].x, 22);
  assert.equal(json.bands.detail.items[0].y, 6);
  editor.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
  await tick(60);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.detail.items.length, 1);
  assert.equal(json.bands.detail.items[0].field, "tutar");
  // Band height handle: detail 8 → 14 mm.
  const band = /** @type {HTMLElement} */ (el.querySelector('.lcd-band[data-band="detail"]'));
  const handleEl = /** @type {HTMLElement} */ (band.querySelector(".lcd-band-rs"));
  const hr = handleEl.getBoundingClientRect();
  await drag(handleEl, hr.left + 50, hr.top + 3, hr.left + 50, hr.top + 3 + 6 * zoom);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.detail.height, 14);
  // Undo restores the height.
  /** @type {HTMLButtonElement} */ (el.querySelector('[data-action="undo"]')).click();
  await tick(60);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.detail.height, 8);
  handle.destroy();
  el.remove();
});

test.browser("designer: add item buttons, groups, missing bands, library drop and preview of band pages", async () => {
  const { el, handle } = await designer({
    type: "report",
    title: "Bant ekleme",
    page: { size: "A5", margins: 10 },
    bands: {
      detail: { height: 6, items: [{ kind: "field", x: 0, y: 0, w: 40, h: 6, field: "bolge" }] },
    },
    components: [],
  });
  // "Alan" adds a field item to the detail band (default target) under the existing item and grows the band.
  /** @type {HTMLButtonElement} */ (el.querySelector('[data-add="field"]')).click();
  await tick(60);
  let json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.detail.items.length, 2);
  assert.equal(json.bands.detail.items[1].y, 6);
  assert.equal(json.bands.detail.height, 12);
  assert.ok(
    el.querySelector('.lcd-bi[data-path=\'["bands","detail","items",1]\']')?.classList.contains(
      "lcd-selected",
    ),
  );
  // Missing bands show "+" buttons; adding the page header creates it.
  const addPageHeader = /** @type {HTMLButtonElement} */ (el.querySelector(
    '.lcd-band[data-band="pageHeader"] .lcd-band-add',
  ));
  assert.ok(addPageHeader);
  addPageHeader.click();
  await tick(60);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.deepEqual(json.bands.pageHeader, { height: 8, items: [] });
  // With the page header selected, "Etiket" lands in it.
  /** @type {HTMLButtonElement} */ (el.querySelector('[data-add="label"]')).click();
  await tick(60);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.pageHeader.items.length, 1);
  assert.equal(json.bands.pageHeader.items[0].kind, "label");
  // Groups: "+ Grup" picks the first dimension and renders header/footer bands.
  /** @type {HTMLButtonElement} */ (el.querySelector('[data-action="add-group"]')).click();
  await tick(60);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.groups.length, 1);
  assert.equal(json.bands.groups[0].field, "bolge");
  assert.ok(el.querySelector('.lcd-band[data-band="group0header"] .lcd-bi'));
  assert.ok(el.querySelector('.lcd-band[data-band="group0footer"]'));
  assert.ok(el.querySelector(".lcd-props h3")?.textContent?.includes("Grup: bolge"));
  // Barcode button embeds a barcode component item.
  /** @type {HTMLButtonElement} */ (el.querySelector('[data-add="barcode"]')).click();
  await tick(60);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  const allItems = [
    json.bands.detail,
    json.bands.pageHeader,
    json.bands.groups[0].header,
    json.bands.groups[0].footer,
  ]
    .flatMap((b) => b.items);
  assert.ok(
    allItems.some((/** @type {any} */ i) => i.kind === "component" && i.spec?.type === "barcode"),
  );
  // Library drag: drop a KPI card onto the group header band area.
  const palette = /** @type {HTMLElement} */ (el.querySelector('.lcd-item[data-entry="stat"]'));
  assert.ok(palette, "stat palette entry");
  const area = /** @type {HTMLElement} */ (el.querySelector(
    '.lcd-band[data-band="group0header"] .lcd-band-area',
  ));
  const pr = palette.getBoundingClientRect();
  const ar = area.getBoundingClientRect();
  await drag(palette, pr.left + 5, pr.top + 5, ar.left + ar.width / 2, ar.top + ar.height / 2);
  json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  const dropped = json.bands.groups[0].header.items.find((/** @type {any} */ i) =>
    i.spec?.type === "stat"
  );
  assert.ok(dropped, "stat dropped into the group header as a component item");
  // Preview renders the banded report with real pages.
  /** @type {HTMLButtonElement} */ (el.querySelector('[data-mode="preview"]')).click();
  await tick(400);
  const pages = el.querySelectorAll(".lcd-preview .cv-rb-page");
  assert.ok(pages.length >= 1, "preview shows band pages");
  assert.ok(el.querySelector(".lcd-preview .cv-rb-slot"), "embedded components render in preview");
  handle.destroy();
  el.remove();
});

test.browser("designer: band editor keeps manual zoom across commits", async () => {
  const { el, handle } = await designer({
    type: "report",
    title: "Bant yakınlaştırma",
    page: { size: "A4", margins: 10 },
    bands: {
      detail: { height: 8, items: [{ kind: "field", x: 0, y: 0, w: 40, h: 6, field: "bolge" }] },
    },
    components: [],
  });
  const inst = /** @type {any} */ (handle.instance);
  const ed0 = inst.bandEditor;
  assert.ok(ed0, "band editor mounted");
  assert.ok(ed0.zoom !== 3 || !ed0.fitZoom, "fit zoom measured from a real width");
  // Manual zoom via the toolbar, then a commit (keyboard nudge) that rebuilds the canvas.
  /** @type {HTMLButtonElement} */ (el.querySelector('[data-action="zoom-in"]')).click();
  await tick(40);
  const manual = inst.bandEditor.zoom;
  assert.equal(inst.bandEditor.fitZoom, false);
  const item = /** @type {HTMLElement} */ (el.querySelector(
    '.lcd-bi[data-path=\'["bands","detail","items",0]\']',
  ));
  const r = item.getBoundingClientRect();
  pointer(item, "pointerdown", r.left + 4, r.top + 4);
  pointer(document, "pointerup", r.left + 4, r.top + 4);
  await tick(40);
  const editor = /** @type {HTMLElement} */ (el.querySelector(".lcd-bands"));
  editor.focus();
  // Delete commits and rebuilds the canvas with a fresh band editor.
  editor.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
  await tick(80);
  assert.ok(inst.bandEditor !== ed0, "canvas rebuilt a new band editor");
  assert.equal(inst.bandEditor.zoom, manual);
  assert.equal(inst.bandEditor.fitZoom, false);
  const json = JSON.parse(/** @type {string} */ (await handle.export("json")));
  assert.equal(json.bands.detail.items.length, 0);
  handle.destroy();
  el.remove();
});
