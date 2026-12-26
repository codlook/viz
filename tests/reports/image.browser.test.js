import { assert, test } from "../harness.js";
import { elementToImage, renderImage } from "../../src/reports/image.js";

const HTML = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>t</title>
<style>body{margin:0;padding:16px;font:14px Arial;background:#fff}h1{color:#2563eb}
table{border-collapse:collapse}td,th{border:1px solid #cbd5e1;padding:4px 8px}</style></head>
<body><h1>Satış Raporu</h1><table><thead><tr><th>Ürün</th><th>Tutar</th></tr></thead>
<tbody><tr><td>Kalem</td><td>₺50,00</td></tr></tbody></table></body></html>`;

/** @param {Blob} blob */
async function decode(blob) {
  const bmp = await createImageBitmap(blob);
  const size = { width: bmp.width, height: bmp.height };
  bmp.close();
  return size;
}

test.browser("renderImage rasterises a standalone HTML document to PNG and removes its frame", async () => {
  const before = document.querySelectorAll("iframe").length;
  const blob = await renderImage(HTML, { width: 400, scale: 1 });
  assert.ok(blob instanceof Blob && blob.type === "image/png", "PNG blob");
  assert.ok(blob.size > 0, `size ${blob.size}`);
  const size = await decode(blob);
  assert.equal(size.width, 400, "bitmap width follows the page width");
  assert.ok(size.height > 40, `bitmap height ${size.height}`);
  assert.equal(document.querySelectorAll("iframe").length, before, "hidden frame removed");
});

test.browser("renderImage honours scale and jpeg type", async () => {
  const blob = await renderImage(HTML, { width: 200, scale: 2, type: "jpeg", quality: 0.8 });
  assert.equal(blob.type, "image/jpeg");
  const size = await decode(blob);
  assert.equal(size.width, 400);
});

test.browser("elementToImage captures a mounted element; empty input rejects with EXPORT_FAILED", async () => {
  const host = document.getElementById("sandbox") ?? document.body;
  const box = document.createElement("div");
  box.style.cssText = "width:120px;height:40px;background:#16a34a;color:#fff;font:14px Arial";
  box.textContent = "KPI";
  host.append(box);
  try {
    const blob = await elementToImage(box, { scale: 1 });
    assert.equal(blob.type, "image/png");
    const size = await decode(blob);
    assert.equal(size.width, 120);
    assert.equal(size.height, 40);
  } finally {
    box.remove();
  }
  let code = "";
  try {
    await renderImage("   ");
  } catch (err) {
    code = /** @type {any} */ (err).code;
  }
  assert.equal(code, "EXPORT_FAILED");
});
