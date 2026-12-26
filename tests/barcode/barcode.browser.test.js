import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";

const sandbox = () => {
  const host = document.getElementById("sandbox") ?? document.body;
  const el = document.createElement("div");
  el.style.width = "400px";
  host.append(el);
  return el;
};

test.browser("barcode renders Code128 into an SVG, exports PNG/SVG and re-renders on update", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "barcode",
    title: "Sevkiyat",
    value: "ABC-123",
    format: "code128",
    label: "Koli etiketi",
    height: 40,
  });
  await handle.ready;
  const svg = el.querySelector(".cv-barcode .cv-body svg");
  assert.ok(svg, "svg rendered");
  assert.ok((svg?.querySelectorAll("rect").length ?? 0) > 5, "bars drawn as rects");
  assert.equal(svg?.getAttribute("aria-label"), "ABC-123");
  assert.equal(el.querySelector(".cv-title")?.textContent, "Sevkiyat");
  assert.equal(el.querySelector(".cv-barcode-label")?.textContent, "Koli etiketi");
  assert.ok(svg?.textContent?.includes("ABC-123"), "value printed under the bars");

  const model = await /** @type {any} */ (handle.instance).exportModel();
  assert.equal(model.kind, "image");
  assert.equal(model.title, "Sevkiyat");
  assert.ok(model.dataUrl.startsWith("data:image/png;base64,"), "PNG data URL");
  assert.ok(model.width > 0 && model.height > 0);
  const bmp = await createImageBitmap(await /** @type {Blob} */ (await handle.export("png")));
  assert.ok(bmp.width > 0);
  bmp.close();
  const svgBlob = /** @type {Blob} */ (await handle.export("svg"));
  assert.equal(svgBlob.type, "image/svg+xml");
  assert.ok((await svgBlob.text()).startsWith("<svg"));
  assert.equal(await handle.export("value"), "ABC-123");

  await handle.update({ value: "XYZ-9", format: "code39", displayValue: false });
  const svg2 = el.querySelector(".cv-barcode svg");
  assert.ok(svg2 && svg2 !== svg, "re-rendered");
  assert.equal(svg2?.getAttribute("aria-label"), "XYZ-9");
  assert.ok(!svg2?.textContent?.includes("XYZ-9"), "displayValue false hides text");
  handle.destroy();
});

test.browser("barcode QR renders module rects in a scalable viewBox", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "barcode",
    value: "https://example.com/ş",
    format: "qr",
    errorCorrection: "H",
    displayValue: true,
    width: 3,
  });
  await handle.ready;
  const svg = el.querySelector(".cv-barcode svg");
  assert.ok(svg, "svg rendered");
  const vb = svg?.getAttribute("viewBox")?.split(" ").map(Number) ?? [];
  assert.ok(vb[2] >= 21 + 2 && vb[2] === vb[3], `square viewBox ${vb.join(" ")}`);
  assert.ok((svg?.querySelectorAll("g rect").length ?? 0) > 100, "module rects");
  assert.equal(el.querySelector(".cv-barcode-text")?.textContent, "https://example.com/ş");
  const model = await /** @type {any} */ (handle.instance).exportModel();
  assert.ok(model.dataUrl.startsWith("data:image/png;base64,"));
  assert.equal(model.width, model.height);
  handle.destroy();
});

test.browser("barcode reports an invalid EAN-13 instead of rendering blank", async () => {
  const el = sandbox();
  /** @type {any[]} */
  const errors = [];
  const handle = render(el, { type: "barcode", value: "1234567890123", format: "ean13" }, {
    onError: (e) => errors.push(e),
  });
  await handle.ready;
  assert.ok(el.querySelector(".cv-error"), "error box rendered");
  assert.equal(errors.length, 1);
  assert.equal(errors[0].code, "COMPONENT_FAILED");
  assert.ok(/not a valid ean13/.test(errors[0].message), errors[0].message);
  assert.ok(!el.querySelector("svg"), "no blank barcode");

  await handle.update({ value: "4006381333931" });
  assert.ok(el.querySelector("svg"), "valid checksum renders");
  assert.ok(!el.querySelector(".cv-error"));
  handle.destroy();
});

test.browser("barcode value from `field` (first row) and from a template with params", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "barcode",
    field: "sku",
    format: "ean8",
    data: [{ sku: "96385074" }, { sku: "00000000" }],
  });
  await handle.ready;
  assert.equal(el.querySelector("svg")?.getAttribute("aria-label"), "96385074");
  handle.destroy();

  const el2 = sandbox();
  const h2 = render(el2, {
    type: "barcode",
    value: "ORD-{{ params.order }}-{{ count }}",
    format: "code128",
    data: [{ a: 1 }, { a: 2 }],
  }, { params: { order: 77 } });
  await h2.ready;
  assert.equal(el2.querySelector("svg")?.getAttribute("aria-label"), "ORD-77-2");
  h2.destroy();

  const el3 = sandbox();
  /** @type {any[]} */
  const errors = [];
  const h3 = render(el3, { type: "barcode", field: "missing", data: [{ a: 1 }] }, {
    onError: (e) => errors.push(e),
  });
  await h3.ready;
  assert.equal(errors[0]?.code, "COMPONENT_FAILED");
  assert.ok(/no value/.test(errors[0]?.message), "empty value is an error");
  h3.destroy();
});

test.browser("barcode inside a report exports as an image section", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "report",
    title: "Etiket",
    date: "2026-01-15",
    showToolbar: false,
    data: [{ no: "4006381333931" }],
    components: [{ type: "barcode", field: "no", format: "ean13", sectionTitle: "Barkod" }],
  });
  await handle.ready;
  const model = await /** @type {any} */ (handle.instance).buildModel();
  assert.equal(model.sections.length, 1);
  assert.equal(model.sections[0].kind, "image");
  assert.equal(model.sections[0].sectionTitle, "Barkod");
  assert.ok(model.sections[0].dataUrl.startsWith("data:image/png;base64,"));
  const html = /** @type {Blob} */ (await handle.export("html"));
  assert.ok((await html.text()).includes("data:image/png;base64,"), "HTML export embeds the PNG");
  handle.destroy();
});
