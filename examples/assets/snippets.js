// Usage snippets for the example galleries: given a spec, produce the same thing as JSON, plain
// HTML, React and Vue code, and mount a tab strip with a copy button above the rendered output.
// The code is generated from the live spec so it can never drift from what the card shows.

import { detectLang, translator } from "../../docs/assets/i18n.js";

const TAB_KEY = "codlook-viz:snippet-tab";
const SAMPLE_ROWS = 3;
export const TABS = /** @type {const} */ (["json", "html", "react", "vue"]);
const LABELS = { json: "JSON", html: "HTML", react: "React", vue: "Vue" };

/**
 * ASCII PascalCase identifier from a human title ("Line – Aylık satış" → "LineAylikSatis").
 * @param {string} title
 * @param {string} [fallback]
 */
export function pascalCase(title, fallback = "Example") {
  const ascii = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/İ/g, "I");
  const words = ascii.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const out = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  const safe = out.replace(/^[0-9]+/, "");
  return safe || fallback;
}

/**
 * Serialises a spec as a JavaScript object literal, with `data` replaced by a variable reference.
 * JSON is valid JavaScript, so this stays copy-paste-safe.
 * @param {Record<string, unknown>} spec
 * @param {string} indent  Indentation prefix for every line after the first.
 */
function specLiteral(spec, indent) {
  const { data: _data, ...rest } = spec;
  const json = JSON.stringify(rest, null, 2);
  const withData = json === "{}" ? "{\n  data\n}" : json.replace(/\n}$/, ",\n  data\n}");
  return withData.split("\n").join("\n" + indent);
}

/**
 * The data array: the first rows for real, the rest as a comment so the sample stays short.
 * @param {unknown} data
 * @param {string} indent
 */
function dataLiteral(data, indent) {
  if (!Array.isArray(data)) return "[]";
  // Spaces after separators so long rows wrap at natural points in the code box.
  const head = data.slice(0, SAMPLE_ROWS).map((r) =>
    JSON.stringify(r).replace(/","/g, ', "').replace(/":/g, '": ')
  );
  const more = data.length - head.length;
  const lines = [...head.map((l) => l + ","), ...(more > 0 ? [`// … +${more} rows`] : [])];
  if (!lines.length) return "[]";
  return `[\n${lines.map((l) => indent + "  " + l).join("\n")}\n${indent}]`;
}

/**
 * @param {Record<string, unknown>} spec
 * @param {{ title?: string, minHeight?: number }} [opts]
 * @returns {Record<typeof TABS[number], string>}
 */
export function snippetsFor(spec, opts = {}) {
  const name = pascalCase(opts.title ?? String(spec.title ?? spec.type ?? "Example"));
  const minHeight = opts.minHeight ?? 320;
  const data = Array.isArray(spec.data) ? spec.data : [];
  const jsonSpec = { ...spec, data: data.slice(0, SAMPLE_ROWS) };
  const json = JSON.stringify(jsonSpec, null, 2);
  const html = `<div id="viz"></div>

<script type="module">
  import { render } from "codlook-viz";

  const data = ${dataLiteral(data, "  ")};

  render("#viz", ${specLiteral(spec, "  ")});
</script>`;
  const react = `import { useEffect, useRef } from "react";
import { render } from "codlook-viz";

const data = ${dataLiteral(data, "")};

const spec = ${specLiteral(spec, "")};

export function ${name}() {
  const host = useRef(null);
  useEffect(() => {
    const handle = render(host.current, spec);
    return () => handle.destroy();
  }, []);
  return <div ref={host} style={{ minHeight: ${minHeight} }} />;
}`;
  const vue = `<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import { render } from "codlook-viz";

const data = ${dataLiteral(data, "")};

const spec = ${specLiteral(spec, "")};

const host = ref(null);
let handle = null;
onMounted(() => {
  handle = render(host.value, spec);
});
onBeforeUnmount(() => handle?.destroy());
</script>

<template>
  <div ref="host" style="min-height: ${minHeight}px"></div>
</template>`;
  return { json, html, react, vue };
}

/** @returns {typeof TABS[number]} */
function storedTab() {
  try {
    const v = localStorage.getItem(TAB_KEY);
    if (v && TABS.includes(/** @type {any} */ (v))) return /** @type {any} */ (v);
  } catch {
    // storage unavailable
  }
  return "json";
}

/** @type {Set<(tab: string) => void>} */
const listeners = new Set();

/**
 * Mounts the tab strip + code box into `container`. Every strip on the page follows the same
 * selection, which is remembered across visits.
 * @param {HTMLElement} container
 * @param {Record<string, unknown>} spec
 * @param {{ title?: string, minHeight?: number, note?: string }} [opts]
 */
export function mountSnippets(container, spec, opts = {}) {
  const doc = container.ownerDocument;
  const t = translator(detectLang());
  const code = snippetsFor(spec, opts);
  const rows = Array.isArray(spec.data) ? spec.data.length : 0;
  container.classList.add("snip");
  const strip = doc.createElement("div");
  strip.className = "snip-tabs";
  strip.setAttribute("role", "tablist");
  const pre = doc.createElement("pre");
  pre.className = "snip-code";
  pre.tabIndex = 0;
  const note = doc.createElement("div");
  note.className = "snip-note";
  /** @type {Record<string, HTMLButtonElement>} */
  const buttons = {};
  const show = (/** @type {string} */ tab) => {
    pre.textContent = code[/** @type {keyof typeof code} */ (tab)];
    pre.dataset.lang = tab;
    for (const [k, b] of Object.entries(buttons)) {
      b.setAttribute("aria-selected", String(k === tab));
      b.tabIndex = k === tab ? 0 : -1;
    }
    note.textContent = rows > SAMPLE_ROWS
      ? t("data: {0} satırdan ilk {1} tanesi gösteriliyor", [rows, SAMPLE_ROWS]) +
        (opts.note ? ` · ${opts.note}` : "")
      : opts.note ?? "";
    note.hidden = !note.textContent;
  };
  for (const tab of TABS) {
    const b = doc.createElement("button");
    b.type = "button";
    b.setAttribute("role", "tab");
    b.textContent = LABELS[tab];
    b.addEventListener("click", () => {
      try {
        localStorage.setItem(TAB_KEY, tab);
      } catch {
        // ignore
      }
      for (const fn of listeners) fn(tab);
    });
    buttons[tab] = b;
    strip.append(b);
  }
  strip.addEventListener("keydown", (e) => {
    const order = [...TABS];
    const i = order.indexOf(/** @type {any} */ (pre.dataset.lang));
    const next = e.key === "ArrowRight"
      ? order[(i + 1) % order.length]
      : e.key === "ArrowLeft"
      ? order[(i - 1 + order.length) % order.length]
      : null;
    if (next) {
      e.preventDefault();
      buttons[next].click();
      buttons[next].focus();
    }
  });
  const copy = doc.createElement("button");
  copy.type = "button";
  copy.className = "snip-copy";
  copy.textContent = t("Kopyala");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent ?? "");
      copy.textContent = t("Kopyalandı");
    } catch {
      copy.textContent = t("Kopyalanamadı");
    }
    setTimeout(() => (copy.textContent = t("Kopyala")), 1500);
  });
  strip.append(copy);
  container.append(strip, pre, note);
  listeners.add(show);
  show(storedTab());
  return {
    show,
    destroy() {
      listeners.delete(show);
      container.replaceChildren();
    },
  };
}
