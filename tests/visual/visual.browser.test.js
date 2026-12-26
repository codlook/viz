// Visual regression: charts compare downsampled pixels of the real PNG export; table, dashboard
// and report compare a normalised DOM structure snapshot. Baselines live in baselines.js.
import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";
import { BASELINES as DESKTOP } from "./baselines.js";
import { BASELINES as HEADLESS } from "./baselines.headless.js";

// Rendering differs between a windowed GPU browser and headless Chromium (fonts, antialiasing), so
// each profile keeps its own baselines. The headless runner passes ?visual-profile=headless.
const PROFILE = typeof location !== "undefined" &&
    /[?&]visual-profile=headless/.test(location.search)
  ? "headless"
  : "desktop";
const BASELINES = PROFILE === "headless" ? HEADLESS : DESKTOP;

const W = 32, H = 18;
const g = /** @type {any} */ (globalThis);
g.__visualSignatures = g.__visualSignatures ?? {};
const soft = () => typeof location !== "undefined" && /[?&]visual=soft/.test(location.search);
/** In soft mode a mismatch is recorded here (and in #cc-visual-warnings) instead of failing. */
const warnings = /** @type {string[]} */ ([]);
/** @param {string} msg */
function warn(msg) {
  warnings.push(msg);
  let pre = document.getElementById("cc-visual-warnings");
  if (!pre) {
    pre = document.createElement("pre");
    pre.id = "cc-visual-warnings";
    pre.hidden = true;
    document.body.append(pre);
  }
  pre.textContent = JSON.stringify(warnings);
  console.warn("visual (soft):", msg);
}
const recording = () =>
  Boolean(g.__VISUAL_RECORD__) ||
  (typeof location !== "undefined" && /[?&]visual=record/.test(location.search));

function host() {
  const el = document.createElement("div");
  el.style.cssText = "width:640px;position:absolute;left:0;top:0;background:#fff";
  document.body.append(el);
  return el;
}

/** @param {Blob|string} png */
async function thumbnail(png) {
  const url = typeof png === "string" ? png : URL.createObjectURL(png);
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = () => res(null);
    img.onerror = rej;
    img.src = url;
  });
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);
  const { data } = ctx.getImageData(0, 0, W, H);
  /** @type {number[]} */
  const px = [];
  for (let i = 0; i < data.length; i += 4) {
    px.push(Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]));
  }
  if (typeof png !== "string") URL.revokeObjectURL(url);
  return px;
}

/** @param {number[]} a @param {number[]} b */
function imageDiff(a, b) {
  let sum = 0, big = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    sum += d;
    if (d > 48) big++;
  }
  return { mean: sum / a.length, bigFraction: big / a.length };
}

/** Structure snapshot: tags, stable classes, data attributes and text – no ids, no inline sizes. */
/** @param {Element} root */
function snapshot(root) {
  /** @type {string[]} */
  const lines = [];
  /** @param {Element} el @param {number} depth */
  const walk = (el, depth) => {
    const tag = el.tagName.toLowerCase();
    if (tag === "canvas" || tag === "svg" || tag === "style") {
      lines.push(`${"  ".repeat(depth)}<${tag}>`);
      return;
    }
    const classes = [...el.classList].filter((c) => !/\d/.test(c)).sort().join(".");
    const attrs = [...el.attributes]
      .filter((a) =>
        a.name.startsWith("data-") && !/id$/.test(a.name) && !/^data-cc-(uid|key)/.test(a.name)
      )
      .map((a) => `${a.name}=${a.value}`)
      .sort()
      .join(" ");
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) =>
      n.textContent?.trim()
    ).filter(Boolean).join("|");
    lines.push(
      `${"  ".repeat(depth)}<${tag}${classes ? "." + classes : ""}${
        attrs ? " " + attrs : ""
      }>${text}`,
    );
    for (const child of el.children) walk(child, depth + 1);
  };
  walk(root, 0);
  return lines;
}

/** @param {string[]} lines */
function fnv(lines) {
  let h = 0x811c9dc5;
  for (const ch of lines.join("\n")) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/**
 * @param {string} name
 * @param {{ kind: "image", pixels: number[] } | { kind: "dom", hash: string, nodes: number, lines: string[] }} actual
 */
function compare(name, actual) {
  const stored = BASELINES[name];
  g.__visualSignatures[name] = actual.kind === "image"
    ? actual
    : { kind: "dom", hash: actual.hash, nodes: actual.nodes };
  g.__visualSnapshots = g.__visualSnapshots ?? {};
  if (actual.kind === "dom") g.__visualSnapshots[name] = actual.lines;
  if (recording()) {
    // Expose the signatures in the DOM too, so a headless runner (--dump-dom) can collect them.
    let pre = document.getElementById("cc-visual-signatures");
    if (!pre) {
      pre = document.createElement("pre");
      pre.id = "cc-visual-signatures";
      pre.hidden = true;
      document.body.append(pre);
    }
    pre.textContent = JSON.stringify({ profile: PROFILE, signatures: g.__visualSignatures });
    return;
  }
  assert.ok(
    stored,
    `${name}: no baseline recorded (set window.__VISUAL_RECORD__ and copy __visualSignatures)`,
  );
  if (actual.kind === "image" && stored?.kind === "image") {
    const diff = imageDiff(actual.pixels, stored.pixels);
    const ok = diff.mean <= 6 && diff.bigFraction <= 0.03;
    const msg = `${name}: image differs (mean ${diff.mean.toFixed(1)}, ${
      (diff.bigFraction * 100).toFixed(1)
    }% pixels changed a lot)`;
    if (!ok && soft()) warn(msg);
    else assert.ok(ok, msg);
  } else if (actual.kind === "dom" && stored?.kind === "dom") {
    if (actual.nodes !== stored.nodes || actual.hash !== stored.hash) {
      // Keep the signature lines in the DOM so a headless runner (--dump-dom) can show them.
      const pre = document.createElement("pre");
      pre.id = `cc-visual-dom-${name}`;
      pre.hidden = true;
      pre.textContent = actual.lines.join("\n");
      document.body.append(pre);
    }
    assert.equal(actual.nodes, stored.nodes, `${name}: node count changed`);
    assert.equal(
      actual.hash,
      stored.hash,
      `${name}: DOM structure changed (see window.__visualSnapshots["${name}"])`,
    );
  } else {
    assert.ok(false, `${name}: baseline kind mismatch`);
  }
}

const rows = [
  { ay: "Oca", gelir: 120, gider: 90, bolge: "Ege" },
  { ay: "Şub", gelir: 135, gider: 100, bolge: "Ege" },
  { ay: "Mar", gelir: 150, gider: 95, bolge: "Marmara" },
  { ay: "Nis", gelir: 142, gider: 110, bolge: "Marmara" },
  { ay: "May", gelir: 160, gider: 120, bolge: "Akdeniz" },
];

const CHARTS = /** @type {Record<string, Record<string, unknown>>} */ ({
  "chart-bar": { chart: "bar", xField: "ay", yFields: ["gelir", "gider"] },
  "chart-line-area": { chart: "area", xField: "ay", yField: "gelir", smooth: true },
  "chart-donut": { chart: "donut", nameField: "ay", valueField: "gelir" },
  "chart-preset-income-expense": {
    preset: "income-expense",
    xField: "ay",
    fields: { income: "gelir", expense: "gider" },
  },
});

test.browser("visual: chart renders match their PNG baselines", async () => {
  for (const [name, spec] of Object.entries(CHARTS)) {
    const el = host();
    const h = render(el, {
      type: "chart",
      data: rows,
      animation: false,
      height: 360,
      width: 640,
      ...spec,
    });
    await h.ready;
    await new Promise((r) => setTimeout(r, 80));
    const png = /** @type {Blob|string} */ (await h.export("png"));
    compare(name, { kind: "image", pixels: await thumbnail(png) });
    h.destroy();
    el.remove();
  }
});

test.browser("visual: table, dashboard and report DOM structures match their baselines", async () => {
  const specs = /** @type {Record<string, Record<string, unknown>>} */ ({
    "table-grouped": {
      type: "table",
      data: rows,
      groupBy: "bolge",
      columns: [{ field: "ay", header: "Ay" }, {
        field: "gelir",
        header: "Gelir",
        type: "number",
        format: "currency",
        aggregate: "sum",
      }, { field: "gider", header: "Gider", type: "number", aggregate: "sum" }],
    },
    "dashboard-kpis": {
      type: "dashboard",
      toolbar: false,
      data: rows,
      columns: 12,
      rowHeight: 40,
      filters: [{ field: "bolge", label: "Bölge", type: "select" }],
      widgets: [{
        id: "a",
        x: 0,
        y: 0,
        w: 4,
        h: 2,
        component: { type: "stat", field: "gelir", fn: "sum", label: "Gelir", format: "currency" },
      }, {
        id: "b",
        x: 4,
        y: 0,
        w: 4,
        h: 2,
        component: { type: "stat", field: "gider", fn: "sum", label: "Gider", format: "currency" },
      }, {
        id: "c",
        x: 8,
        y: 0,
        w: 4,
        h: 2,
        component: {
          type: "stat",
          expr: "sum(rows, 'gelir') - sum(rows, 'gider')",
          label: "Kâr",
          format: "currency",
          colorBySign: true,
        },
      }],
    },
    "report-basic": {
      type: "report",
      title: "Görsel Test",
      subtitle: "Alt başlık",
      company: { name: "Codlook Chart" },
      period: { label: "2026" },
      date: "2026-01-15", // pinned: the default (today) would change the DOM signature daily
      showToolbar: false,
      data: rows,
      components: [{ type: "text", text: "Toplam {{ count }} kayıt", sectionTitle: "Özet" }, {
        type: "table",
        columns: [{ field: "ay" }, { field: "gelir", type: "number" }],
      }],
    },
  });
  for (const [name, spec] of Object.entries(specs)) {
    const el = host();
    const h = render(el, spec);
    await h.ready;
    await new Promise((r) => setTimeout(r, 80));
    const lines = snapshot(el);
    compare(name, { kind: "dom", hash: fnv(lines), nodes: lines.length, lines });
    h.destroy();
    el.remove();
  }
});
