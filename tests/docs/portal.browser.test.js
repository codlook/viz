// Portal integration tests: routing, markdown rendering, live examples, generated blocks,
// search, theme, playground and a sweep over every page checking for render errors.
import { assert, test } from "../harness.js";
import {
  createPortal,
  decodeSpec,
  encodeSpec,
  memoryRouter,
  parseRoute,
} from "../../docs/assets/portal.js";
import { PAGES } from "../../docs/assets/pages.js";
import { loadMessages } from "../../docs/assets/i18n.js";

const BASE = new URL("../../docs/", import.meta.url).href;
const tick = (/** @type {number} */ ms = 50) => new Promise((r) => setTimeout(r, ms));

function host() {
  const el = document.createElement("div");
  el.style.width = "1200px";
  document.body.append(el);
  return el;
}

/**
 * Waits until no `.dp-loading` placeholder remains in the article and every component the page
 * mounted (version KPIs, schema tables, gallery) has settled (bounded).
 * @param {{ pageHandles: Set<{ ready: Promise<unknown> }> }} portal
 * @param {HTMLElement} root
 */
async function settled(portal, root, timeout = 8000) {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (!root.querySelector(".dp-article .dp-loading")) {
      await Promise.allSettled([...portal.pageHandles].map((h) => h.ready));
      return;
    }
    await tick(40);
  }
  throw new Error("page did not settle");
}

test("portal: route parsing and spec encoding round-trip", () => {
  assert.deepEqual([parseRoute("").page, parseRoute("#/").page], ["introduction", "introduction"]);
  const r = parseRoute("#/chart-engine/drill-down?x=1");
  assert.equal(r.page, "chart-engine");
  assert.equal(r.anchor, "drill-down");
  assert.equal(r.query.get("x"), "1");
  const text = '{"type":"chart","title":"Şğü İ"}';
  assert.equal(decodeSpec(encodeSpec(text)), text);
});

test.browser("portal: shell, navigation, breadcrumbs, TOC, pager, live block, copy button", async () => {
  const el = host();
  const router = memoryRouter("#/introduction");
  const portal = createPortal(el, {
    baseUrl: BASE,
    router,
    theme: "light",
    setTitle: false,
    lang: "tr",
  });
  await portal.ready;
  await settled(portal, el);
  assert.ok(
    el.querySelector(".dp-header .cv-nav-version")?.textContent?.startsWith("v0."),
    "version badge",
  );
  assert.equal(
    el.querySelectorAll(".dp-side a[data-page]").length,
    PAGES.length,
    "sidebar lists every page",
  );
  assert.equal(el.querySelector(".dp-side a.active")?.getAttribute("data-page"), "introduction");
  assert.match(el.querySelector(".dp-crumbs")?.textContent ?? "", /Belgeler.*Başlarken.*Giriş/);
  assert.equal(el.querySelector(".dp-article h1")?.textContent, "Giriş");
  assert.ok(el.querySelectorAll(".dp-toc a").length >= 3, "toc built from h2/h3");
  assert.ok(
    el.querySelector(".dp-version-block .cv-stat-value"),
    "version KPIs rendered by stat component",
  );
  assert.ok(el.querySelector(".dp-article .md-table"), "markdown table");
  assert.ok(
    el.querySelector(".dp-pager .dp-next")?.getAttribute("href")?.includes("installation"),
    "next link",
  );
  // live example renders a real chart and re-renders on edit
  const live = /** @type {HTMLElement} */ (el.querySelector(".dp-live"));
  assert.ok(live.querySelector(".lv-output .cv-chart"), "live block rendered a chart");
  const ta = /** @type {HTMLTextAreaElement} */ (live.querySelector(".lv-editor"));
  ta.value = ta.value.replace('"type": "chart"', '"type": "table"');
  ta.dispatchEvent(new Event("input"));
  await tick(500);
  assert.ok(live.querySelector(".lv-output .cv-grid"), "edit switched the live block to a table");
  ta.value = "{ bozuk";
  ta.dispatchEvent(new Event("input"));
  await tick(500);
  assert.match(live.querySelector(".lv-status")?.textContent ?? "", /JSON hatası/);
  assert.ok(
    live.querySelector(".lv-output .cv-grid"),
    "last valid render stays while JSON is invalid",
  );
  // navigation through the router
  router.set("#/chart-engine/drill-down");
  await tick(100);
  await settled(portal, el);
  assert.equal(el.querySelector(".dp-article h1")?.textContent, "Chart Engine");
  assert.ok(el.querySelector("#drill-down"), "anchor heading exists");
  assert.equal(el.querySelector(".dp-side a.active")?.getAttribute("data-page"), "chart-engine");
  assert.ok(el.querySelectorAll(".dp-live").length >= 5, "chart page has several live examples");
  assert.ok(el.querySelector(".md-code .md-copy"), "copy button on static code blocks");
  // relative markdown links are rewritten to routes
  const anchorLink =
    /** @type {HTMLAnchorElement} */ (el.querySelector('.dp-article a[href^="#/performance"]'));
  assert.ok(anchorLink, "cross page link resolved to a route");
  router.set("#/yok-boyle-sayfa");
  await tick(50);
  assert.match(el.querySelector(".dp-article")?.textContent ?? "", /Sayfa bulunamadı/);
  portal.destroy();
  el.remove();
});

test.browser("portal: generated blocks – schema tables, component gallery, vendors, include", async () => {
  const el = host();
  const router = memoryRouter("#/api-reference");
  const portal = createPortal(el, {
    baseUrl: BASE,
    router,
    theme: "light",
    setTitle: false,
    lang: "tr",
  });
  await portal.ready;
  await settled(portal, el, 15000);
  const schemas = el.querySelectorAll(".dp-schema");
  assert.ok(schemas.length >= 14, `schema tables rendered (${schemas.length})`);
  const chartTable =
    /** @type {HTMLElement} */ (el.querySelector("#chart ~ .dp-schema, #chart + .dp-block"));
  assert.ok(chartTable, "chart schema block follows its heading");
  const rows = el.querySelectorAll(".dp-schema .cv-grid tbody tr").length;
  assert.ok(rows > 100, `schema rows come from live schemas (${rows})`);
  assert.ok(
    [...el.querySelectorAll(".dp-schema .cv-grid tbody td")].some((td) =>
      td.textContent?.includes("candlestick")
    ),
    "chart kinds listed",
  );
  router.set("#/examples");
  await tick(100);
  await settled(portal, el, 20000);
  const cards = el.querySelectorAll(".dp-card");
  assert.ok(cards.length >= 11, `component gallery lists every registered type (${cards.length})`);
  assert.ok(
    el.querySelector('.dp-card[data-type="chart"] .cv-chart'),
    "gallery card renders a live chart",
  );
  assert.ok(
    el.querySelectorAll(".dp-gallery .dp-gallery-card").length >= 9,
    "link gallery via row+html",
  );
  assert.ok(
    el.querySelector('.dp-gallery-card a[target="_blank"]')?.getAttribute("href")?.includes(
      "/examples/",
    ),
    "gallery links resolved against docs base",
  );
  router.set("#/installation");
  await tick(100);
  await settled(portal, el);
  assert.ok(
    el.querySelectorAll(".dp-block .cv-grid tbody tr").length >= 6,
    "vendor table from manifest",
  );
  router.set("#/security");
  await tick(100);
  await settled(portal, el);
  assert.ok(el.querySelector(".dp-include h2"), "SECURITY.md included inline");
  router.set("#/architecture");
  await tick(100);
  await settled(portal, el);
  assert.equal(
    el.querySelector(".dp-article h1")?.textContent?.includes("Codlook VIZ"),
    true,
    "root ARCHITECTURE.md rendered",
  );
  portal.destroy();
  el.remove();
});

test.browser("portal: search dialog, theme toggle, playground presets and designer round-trip", async () => {
  const el = host();
  const router = memoryRouter("#/introduction");
  const portal = createPortal(el, {
    baseUrl: BASE,
    router,
    theme: "light",
    setTitle: false,
    lang: "tr",
  });
  await portal.ready;
  await settled(portal, el);
  portal.openSearch();
  assert.ok(portal.dialog.open, "search dialog opened");
  portal.searchInput.value = "candlestick";
  portal.searchInput.dispatchEvent(new Event("input"));
  await portal.ensureIndex();
  await tick(100);
  const first = /** @type {HTMLAnchorElement} */ (el.querySelector(".dp-results li a"));
  assert.ok(first, "search has results");
  assert.ok(
    first.getAttribute("href")?.startsWith("#/chart-engine"),
    `first hit is the chart page (${first.getAttribute("href")})`,
  );
  portal.searchInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  await tick(100);
  await settled(portal, el);
  assert.equal(el.querySelector(".dp-article h1")?.textContent, "Chart Engine");
  assert.equal(portal.dialog.open, false, "dialog closed after choosing");
  // theme
  assert.equal(el.dataset.cvMode, "light");
  portal.applyTheme("dark");
  assert.equal(el.dataset.cvMode, "dark");
  assert.equal(
    el.querySelector(".dp-live .cv-root")?.getAttribute("data-cv-mode"),
    "dark",
    "live blocks follow the theme",
  );
  portal.applyTheme("light");
  // playground
  router.set("#/playground?preset=table");
  await tick(100);
  await settled(portal, el);
  const pg = /** @type {HTMLElement} */ (el.querySelector(".dp-playground"));
  assert.ok(pg.querySelector(".dp-pg-live .cv-grid"), "preset rendered");
  const select = /** @type {HTMLSelectElement} */ (pg.querySelector(".dp-select"));
  select.value = "kpis";
  select.dispatchEvent(new Event("change"));
  await tick(300);
  assert.ok(pg.querySelectorAll(".dp-pg-live .cv-stat").length >= 4, "preset switch re-rendered");
  /** @type {HTMLElement} */ (pg.querySelector('.dp-seg[data-mode="designer"]')).click();
  await tick(400);
  assert.ok(
    pg.querySelector(".dp-pg-designer.cv-designer"),
    "designer mounted with the current spec",
  );
  const inst = /** @type {any} */ ([...portal.pageHandles].at(-1)?.instance);
  inst.setField([], "title", "Designer'dan", "edit");
  /** @type {HTMLElement} */ (pg.querySelector('.dp-seg[data-mode="json"]')).click();
  await tick(400);
  const editor = /** @type {HTMLTextAreaElement} */ (pg.querySelector(".lv-editor"));
  assert.ok(
    editor.value.includes('"title": "Designer\'dan"'),
    "designer edits flow back to the JSON editor",
  );
  // share link encodes the spec
  const encoded = encodeSpec(editor.value);
  router.set(`#/playground?spec=${encoded}`);
  await tick(100);
  await settled(portal, el);
  assert.ok(
    /** @type {HTMLTextAreaElement} */ (el.querySelector(".dp-playground .lv-editor")).value
      .includes("Designer'dan"),
    "spec restored from URL",
  );
  portal.destroy();
  el.remove();
});

test.browser("portal: English mode switches shell, sidebar, sources and search; falls back with a notice", async () => {
  const el = host();
  const router = memoryRouter("#/introduction");
  await loadMessages("en");
  const portal = createPortal(el, {
    baseUrl: BASE,
    router,
    theme: "light",
    setTitle: false,
    lang: "en",
  });
  await portal.ready;
  await settled(portal, el);
  assert.equal(
    el.querySelector(".dp-side a[data-page='introduction']")?.textContent,
    "Introduction",
  );
  assert.match(
    el.querySelector(".dp-crumbs")?.textContent ?? "",
    /Docs.*Getting started.*Introduction/,
  );
  assert.equal(el.querySelector(".dp-article h1")?.textContent, "Introduction");
  assert.equal(el.querySelector(".cv-nav-lang-code")?.textContent, "EN");
  assert.ok(!el.querySelector(".dp-notice"), "guide pages have an English source");
  router.set("#/changelog");
  await tick(30);
  await settled(portal, el);
  assert.ok(el.querySelector(".dp-notice"), "root markdown falls back to Turkish with a notice");
  assert.match(el.querySelector(".dp-pager")?.textContent ?? "", /Previous.*Release notes/);
  const index = await portal.ensureIndex();
  const hit = index.sections.find((s) => s.page === "introduction");
  assert.ok(hit && !/[çğışöü]/.test(hit.title), "search index built from English sources");
  /** @type {HTMLButtonElement} */ (el.querySelector(".cv-nav-lang-btn")).click();
  /** @type {HTMLButtonElement} */ (el.querySelector(".cv-nav-lang li[data-lang='tr'] button"))
    .click();
  await tick(30);
  await settled(portal, el);
  assert.equal(portal.lang, "tr");
  assert.match(el.querySelector(".dp-crumbs")?.textContent ?? "", /Belgeler.*Diğer.*Changelog/);
  assert.ok(!el.querySelector(".dp-notice"), "no notice in Turkish");
  assert.equal(el.querySelector(".dp-side a[data-page='introduction']")?.textContent, "Giriş");
  portal.destroy();
});

test.browser("portal: every English page renders without errors", async () => {
  const el = host();
  const router = memoryRouter("#/introduction");
  await loadMessages("en");
  const portal = createPortal(el, {
    baseUrl: BASE,
    router,
    theme: "light",
    setTitle: false,
    lang: "en",
  });
  await portal.ready;
  /** @type {string[]} */
  const problems = [];
  for (const page of PAGES.filter((p) => p.source.startsWith("guides/"))) {
    router.set(`#/${page.id}`);
    await tick(30);
    try {
      await settled(portal, el, 20000);
    } catch {
      problems.push(`${page.id}: timeout`);
      continue;
    }
    await tick(150);
    if (!el.querySelector(".dp-article h1")) problems.push(`${page.id}: no h1`);
    if (el.querySelector(".dp-notice")) problems.push(`${page.id}: fell back to Turkish`);
    for (const err of el.querySelectorAll(".dp-article .cv-error, .dp-article .dp-error")) {
      problems.push(`${page.id}: ${err.textContent?.slice(0, 120)}`);
    }
    for (const status of el.querySelectorAll(".dp-article .lv-status[data-kind='error']")) {
      problems.push(`${page.id}: live ${status.textContent?.slice(0, 120)}`);
    }
  }
  assert.deepEqual(problems, [], problems.join("\n"));
  portal.destroy();
});

test.browser("portal: every page renders without errors", async () => {
  const el = host();
  const router = memoryRouter("#/introduction");
  const portal = createPortal(el, {
    baseUrl: BASE,
    router,
    theme: "light",
    setTitle: false,
    lang: "tr",
  });
  await portal.ready;
  /** @type {string[]} */
  const problems = [];
  for (const page of PAGES) {
    router.set(`#/${page.id}`);
    await tick(30);
    try {
      await settled(portal, el, 20000);
    } catch {
      problems.push(`${page.id}: timeout`);
      continue;
    }
    await tick(150);
    if (!el.querySelector(".dp-article h1")) problems.push(`${page.id}: no h1`);
    for (const err of el.querySelectorAll(".dp-article .cv-error, .dp-article .dp-error")) {
      problems.push(`${page.id}: ${err.textContent?.slice(0, 120)}`);
    }
    for (const status of el.querySelectorAll(".dp-article .lv-status[data-kind='error']")) {
      problems.push(`${page.id}: live ${status.textContent?.slice(0, 120)}`);
    }
  }
  assert.deepEqual(problems, [], problems.join("\n"));
  portal.destroy();
  el.remove();
});
