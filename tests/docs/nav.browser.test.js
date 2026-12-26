// Shared site navigation (docs/assets/nav.js): one bar for every page.
import { assert, test } from "../harness.js";
import { createNav, SECTIONS, THEME_KEY } from "../../docs/assets/nav.js";
import {
  applyLang,
  detectLang,
  LANG_KEY,
  LANGUAGES,
  loadMessages,
  matchLang,
  setMessages,
  translator,
} from "../../docs/assets/i18n.js";

test.browser("nav: brand, version badge, section links and active page", () => {
  const nav = createNav({ active: "examples", title: "Grafik galerisi", subtitle: "12 örnek" });
  const root = nav.el;
  assert.equal(root.tagName, "HEADER");
  assert.ok(root.classList.contains("cv-nav"));
  assert.equal(root.querySelector(".cv-nav-brand")?.getAttribute("aria-label"), "Codlook VIZ");
  assert.equal(root.querySelector(".cv-nav-brand img")?.tagName, "IMG");
  assert.equal(
    root.querySelector(".cv-nav-brand")?.textContent?.includes("Codlook"),
    false,
    "no wordmark text",
  );
  assert.ok(root.querySelector(".cv-nav-version")?.textContent?.startsWith("v0."));
  const links = [...root.querySelectorAll(".cv-nav-links a")];
  assert.equal(links.length, SECTIONS.length);
  assert.equal(root.querySelector(".cv-nav-links a[aria-current='page']")?.textContent, "Örnekler");
  assert.equal(root.querySelector(".cv-nav-title span")?.textContent, "Grafik galerisi");
  assert.equal(root.querySelector(".cv-nav-title small")?.textContent, "12 örnek");
  assert.equal(
    root.querySelector(".cv-nav-links a[data-section='home']"),
    null,
    "brand is the home link",
  );
  nav.setLang("en");
  assert.equal(root.querySelector(".cv-nav-links a[aria-current='page']")?.textContent, "Examples");
  nav.setTitle(undefined);
  assert.ok(/** @type {HTMLElement} */ (root.querySelector(".cv-nav-title")).hidden);
});

test.browser("nav: slots take page controls, empty slots are dropped", () => {
  const box = document.createElement("div");
  box.setAttribute("data-nav-slot", "");
  const select = document.createElement("select");
  const button = document.createElement("button");
  button.textContent = "Ekle";
  box.append(select, button);
  document.body.append(box);
  try {
    const nav = createNav({ right: [box], hideSections: true });
    assert.equal(nav.el.querySelectorAll(".cv-nav-right > *").length, 2);
    assert.ok(nav.el.contains(select) && nav.el.contains(button));
    assert.equal(document.body.contains(box), false, "slot container is consumed");
    assert.equal(nav.el.querySelector(".cv-nav-left"), null);
    assert.equal(nav.el.querySelector(".cv-nav-center"), null);
    assert.equal(nav.el.querySelectorAll(".cv-nav-links a").length, 0);
  } finally {
    box.remove();
  }
});

test.browser("nav: theme switch toggles, notifies the page and persists under one key", () => {
  const before = localStorage.getItem(THEME_KEY);
  try {
    /** @type {string[]} */
    const seen = [];
    const nav = createNav({ theme: { initial: "light", onChange: (t) => seen.push(t) } });
    assert.equal(nav.theme, "light");
    assert.equal(nav.el.dataset.theme, "light");
    assert.equal(nav.themeBtn?.textContent, "☾");
    nav.themeBtn?.click();
    assert.equal(nav.theme, "dark");
    assert.equal(nav.el.dataset.theme, "dark");
    assert.equal(nav.themeBtn?.textContent, "☀");
    assert.deepEqual(seen, ["dark"]);
    assert.equal(localStorage.getItem(THEME_KEY), "dark");
    // The page may set the theme itself without being notified back.
    nav.setTheme("light", false);
    assert.deepEqual(seen, ["dark"]);
    assert.equal(nav.theme, "light");
    const silent = createNav({ theme: false });
    assert.equal(silent.themeBtn, null);
    assert.equal(silent.el.querySelector(".cv-nav-theme"), null);
  } finally {
    if (before === null) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, before);
  }
});

test.browser("nav: language menu lists every language and hands the choice to the page", async () => {
  await loadMessages("en");
  /** @type {string[]} */
  const seen = [];
  const nav = createNav({ lang: "tr", onLang: (l) => seen.push(l) });
  document.body.append(nav.el);
  try {
    assert.equal(nav.lang, "tr");
    assert.equal(nav.langBtn?.querySelector(".cv-nav-lang-code")?.textContent, "TR");
    assert.equal(nav.langBtn?.getAttribute("aria-expanded"), "false");
    const items = [...(nav.langList?.querySelectorAll("li") ?? [])];
    assert.deepEqual(items.map((li) => li.dataset.lang), LANGUAGES.map((l) => l.code));
    assert.deepEqual(items.map((li) => li.textContent), LANGUAGES.map((l) => l.name));
    assert.equal(nav.langList?.querySelector("[aria-selected='true']")?.getAttribute("lang"), "tr");
    nav.langBtn?.click();
    assert.equal(nav.langBtn?.getAttribute("aria-expanded"), "true");
    assert.ok(!nav.langList?.hidden, "menu opens");
    /** @type {HTMLButtonElement} */ (nav.langList?.querySelector("li[data-lang='tr'] button"))
      .click();
    assert.deepEqual(seen, [], "choosing the current language does nothing");
    assert.ok(nav.langList?.hidden, "menu closes");
    nav.langBtn?.click();
    /** @type {HTMLButtonElement} */ (nav.langList?.querySelector("li[data-lang='en'] button"))
      .click();
    assert.deepEqual(seen, ["en"], "page decides what a switch does");
    nav.setLang("en");
    assert.equal(nav.lang, "en");
    assert.equal(nav.langBtn?.querySelector(".cv-nav-lang-code")?.textContent, "EN");
    assert.equal(nav.langBtn?.getAttribute("aria-label"), "Language");
    assert.equal(nav.langList?.querySelector("[aria-selected='true']")?.getAttribute("lang"), "en");
    assert.equal(
      nav.el.querySelector(".cv-nav-links a[data-section='docs']")?.textContent,
      "Docs",
    );
    nav.langBtn?.click();
    nav.langBtn?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    assert.ok(nav.langList?.hidden, "Escape closes");
    const none = createNav({ onLang: false });
    assert.equal(none.langBtn, null);
  } finally {
    nav.el.remove();
  }
});

test.browser("i18n: detection order, data-i18n swaps and the translator", () => {
  const before = localStorage.getItem(LANG_KEY);
  try {
    localStorage.setItem(LANG_KEY, "en");
    assert.equal(detectLang(), "en", "remembered choice wins over the browser language");
    localStorage.removeItem(LANG_KEY);
    assert.equal(detectLang(), matchLang(navigator.languages));
    assert.equal(matchLang(["de-AT", "tr-TR", "en"]), "tr", "first offered browser language wins");
    assert.equal(matchLang(["de", "fr"]), "en", "English when none is offered");
    // Two made-up languages so the real English dictionary of the page stays untouched.
    setMessages("yy", {
      Merhaba: "Hello",
      Ara: "Search",
      Kapat: "Close",
      "Ayrıntı: x": "Detail: <code>x</code>",
    });
    setMessages("xx", { Merhaba: "Hello (xx)", "{0} kayıt": "{0} records (xx)" });
    const box = document.createElement("div");
    box.innerHTML =
      '<h1 data-i18n>Merhaba</h1><input placeholder="Ara" data-i18n="placeholder" />' +
      '<button title="Kapat" data-i18n="title">×</button><span>sabit</span>' +
      '<p data-i18n="html">Ayrıntı: <code>x</code></p>';
    applyLang("tr", box);
    assert.equal(box.querySelector("h1")?.textContent, "Merhaba");
    applyLang("yy", box);
    assert.equal(box.querySelector("h1")?.textContent, "Hello");
    assert.equal(box.querySelector("input")?.getAttribute("placeholder"), "Search");
    assert.equal(box.querySelector("button")?.title, "Close");
    assert.equal(box.querySelector("span")?.textContent, "sabit");
    assert.equal(box.querySelector("p")?.innerHTML, "Detail: <code>x</code>");
    applyLang("xx", box);
    assert.equal(
      box.querySelector("h1")?.textContent,
      "Hello (xx)",
      "a second apply keeps the source",
    );
    const t = translator("xx");
    assert.equal(t("{0} kayıt", [3]), "3 records (xx)");
    assert.equal(t("Kopyala"), "Copy", "an untranslated string falls back to English");
    assert.equal(t("Bilinmeyen"), "Bilinmeyen", "then to the source");
    assert.equal(translator("tr")("Merhaba"), "Merhaba");
  } finally {
    if (before === null) localStorage.removeItem(LANG_KEY);
    else localStorage.setItem(LANG_KEY, before);
  }
});
