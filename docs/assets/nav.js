// Shared site navigation for every Codlook VIZ page (landing, docs portal, examples, benchmarks,
// tests, brand). One visual component, one set of links, one theme switch (persisted under a
// single storage key so the choice follows the visitor across pages) and one language menu that
// lists every language of LANGUAGES. Pages add their own controls through the `left`, `center`
// and `right` slots.

import { VERSION } from "../../src/core/index.js";
import { detectLang, isLang, LANGUAGES, switchLang, translator } from "./i18n.js";

export const THEME_KEY = "codlook-viz:theme";
const ROOT = new URL("../../", import.meta.url);

/** Site sections; `label` is the Turkish source (translated like any page text). */
export const SECTIONS = Object.freeze([
  { id: "docs", label: "Belgeler", href: "docs/" },
  { id: "examples", label: "Örnekler", href: "examples/" },
  { id: "playground", label: "Playground", href: "docs/#/playground" },
  { id: "benchmarks", label: "Benchmark", href: "benchmarks/" },
]);

/**
 * @typedef {Object} NavOptions
 * @property {string} [active] Section id highlighted as the current page.
 * @property {string} [title] Page title shown next to the brand.
 * @property {string} [subtitle] Small text after the title.
 * @property {string} [lang] Language code of the labels (default: detectLang()).
 * @property {((lang: string) => void)|false} [onLang] Language choice handler; the default
 *   remembers the choice and reloads the page. `false` hides the menu.
 * @property {(HTMLElement|string)[]} [left] Elements (or selectors) placed before the brand.
 * @property {(HTMLElement|string)[]} [center] Elements placed between the title and the links.
 * @property {(HTMLElement|string)[]} [right] Elements placed after the links (page controls).
 * @property {{ initial?: string, onChange?: (theme: string) => void, persist?: boolean }|false} [theme]
 *   Theme switch (☾/☀). `false` hides it. `initial` overrides the stored choice.
 * @property {string} [brandHref] Where the brand links to (default: repository root).
 * @property {string} [className] Extra class on the header element.
 * @property {boolean} [version] Show the version badge (default true).
 * @property {boolean} [hideSections] Hide the section links (keep brand, slots, theme).
 */

/**
 * Reads the stored theme, falling back to the OS preference.
 * @returns {"light"|"dark"}
 */
export function storedTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === "dark" || v === "light") return v;
  } catch {
    // storage unavailable (private mode, sandboxed iframe)
  }
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/** @param {string} theme */
export function rememberTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

const GLOBE =
  '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3">' +
  '<circle cx="8" cy="8" r="6.5"/><path d="M1.5 8h13M8 1.5c2.2 2.1 2.2 10.9 0 13M8 1.5c-2.2 2.1-2.2 10.9 0 13"/></svg>';

/**
 * Builds the navigation bar.
 * @param {NavOptions} [opts]
 */
export function createNav(opts = {}) {
  let lang = isLang(opts.lang) ? opts.lang : detectLang();
  let t = translator(lang);
  const doc = document;
  const h = (/** @type {string} */ tag, /** @type {Record<string, string>} */ attrs = {}) => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  // Slot entries: elements or selectors; a container marked `data-nav-slot` contributes its children.
  const resolve = (/** @type {(HTMLElement|string)[]|undefined} */ list) =>
    (list ?? [])
      .map((x) => typeof x === "string" ? doc.querySelector(x) : x)
      .flatMap((x) => {
        if (!(x instanceof HTMLElement)) return [];
        if (!x.hasAttribute("data-nav-slot")) return [x];
        const kids = [...x.children].filter((k) => k instanceof HTMLElement);
        x.remove();
        return /** @type {HTMLElement[]} */ (kids);
      });

  const header = h("header", { class: `cv-nav${opts.className ? ` ${opts.className}` : ""}` });
  header.setAttribute("role", "banner");

  const left = h("div", { class: "cv-nav-slot cv-nav-left" });
  left.append(...resolve(opts.left));

  const brand = h("a", { class: "cv-nav-brand", href: opts.brandHref ?? ROOT.href });
  const MARK_LIGHT = new URL("docs/assets/brand/mark.svg", ROOT).href;
  const MARK_DARK = new URL("docs/assets/brand/mark-white.svg", ROOT).href;
  const logo = h("img", {
    src: MARK_LIGHT,
    alt: "",
    width: "28",
    height: "28",
  });
  // Mark + version only; the name stays as the accessible label.
  brand.setAttribute("aria-label", "Codlook VIZ");
  brand.title = "Codlook VIZ";
  brand.append(logo);
  /** @type {HTMLElement|null} */
  let version = null;
  if (opts.version !== false) {
    version = h("span", { class: "cv-nav-version" });
    version.textContent = `v${VERSION}`;
    brand.append(version);
  }

  const title = h("div", { class: "cv-nav-title" });
  /**
   * @param {string|undefined} text
   * @param {string} [sub]
   */
  const setTitle = (text, sub) => {
    title.replaceChildren();
    if (!text) {
      title.hidden = true;
      return;
    }
    title.hidden = false;
    const strong = h("span");
    strong.textContent = text;
    title.append(strong);
    if (sub) {
      const small = h("small");
      small.textContent = sub;
      title.append(small);
    }
  };
  setTitle(opts.title, opts.subtitle);

  const center = h("div", { class: "cv-nav-slot cv-nav-center" });
  center.append(...resolve(opts.center));

  const links = h("nav", { class: "cv-nav-links" });
  if (!opts.hideSections) {
    for (const s of SECTIONS) {
      const a = h("a", { href: new URL(s.href, ROOT).href });
      a.dataset.section = s.id;
      if (s.id === opts.active) a.setAttribute("aria-current", "page");
      links.append(a);
    }
  }

  const right = h("div", { class: "cv-nav-slot cv-nav-right" });
  right.append(...resolve(opts.right));

  const menu = h("button", { class: "cv-nav-menu", type: "button" });
  menu.setAttribute("aria-expanded", "false");
  menu.textContent = "⋯";
  menu.addEventListener("click", () => {
    const open = header.classList.toggle("cv-nav-open");
    menu.setAttribute("aria-expanded", String(open));
  });

  // Language menu: a button with the current code opens a listbox of every language, each in
  // its own name. Mouse, keyboard (arrows, Enter, Esc) and outside clicks are handled here; what
  // a choice does is the page's business (`onLang`), by default remember + reload.
  /** @type {HTMLElement|null} */
  let langBox = null;
  /** @type {HTMLButtonElement|null} */
  let langBtn = null;
  /** @type {HTMLElement|null} */
  let langList = null;
  const openLang = (/** @type {boolean} */ open) => {
    if (!langBox || !langBtn || !langList) return;
    langBox.classList.toggle("cv-nav-lang-open", open);
    langBtn.setAttribute("aria-expanded", String(open));
    langList.hidden = !open;
    if (open) {
      const current = /** @type {HTMLElement|null} */ (langList.querySelector(
        "[aria-selected='true'] button",
      ));
      current?.focus();
    }
  };
  const paintLang = () => {
    if (!langBtn || !langList) return;
    langBtn.replaceChildren();
    langBtn.insertAdjacentHTML("afterbegin", GLOBE);
    const code = h("span", { class: "cv-nav-lang-code", lang });
    code.textContent = lang.toUpperCase();
    langBtn.append(code);
    langBtn.title = t("Dil");
    langBtn.setAttribute("aria-label", t("Dil"));
    for (const li of langList.querySelectorAll("li")) {
      li.setAttribute("aria-selected", String(li.dataset.lang === lang));
    }
  };
  if (opts.onLang !== false) {
    langBox = h("div", { class: "cv-nav-lang" });
    langBtn = /** @type {HTMLButtonElement} */ (h("button", {
      class: "cv-nav-lang-btn",
      type: "button",
      "aria-haspopup": "listbox",
      "aria-expanded": "false",
    }));
    langList = h("ul", { class: "cv-nav-lang-list", role: "listbox" });
    langList.hidden = true;
    for (const l of LANGUAGES) {
      const li = h("li", { role: "option", lang: l.code });
      li.dataset.lang = l.code;
      const b = h("button", { type: "button" });
      b.textContent = l.name;
      b.addEventListener("click", () => {
        openLang(false);
        if (l.code === lang) return;
        if (opts.onLang) opts.onLang(l.code);
        else switchLang(l.code);
      });
      li.append(b);
      langList.append(li);
    }
    langBtn.addEventListener("click", () => openLang(langList?.hidden !== false));
    langBox.addEventListener("keydown", (e) => {
      if (!langList) return;
      const items = /** @type {HTMLButtonElement[]} */ ([...langList.querySelectorAll("button")]);
      const at = items.indexOf(/** @type {HTMLButtonElement} */ (doc.activeElement));
      if (e.key === "Escape") {
        openLang(false);
        langBtn?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (langList.hidden) openLang(true);
        else {
          const step = e.key === "ArrowDown" ? 1 : -1;
          items[(at + step + items.length) % items.length]?.focus();
        }
      } else return;
      e.preventDefault();
    });
    langBox.addEventListener("focusout", (e) => {
      const to = /** @type {Node|null} */ (e.relatedTarget);
      if (!to || !langBox?.contains(to)) openLang(false);
    });
    doc.addEventListener("pointerdown", (e) => {
      if (langList && !langList.hidden && !langBox?.contains(/** @type {Node} */ (e.target))) {
        openLang(false);
      }
    });
    langBox.append(langBtn, langList);
  }

  /** @type {HTMLButtonElement|null} */
  let themeBtn = null;
  let theme = opts.theme === false ? "light" : (opts.theme?.initial ?? storedTheme());
  const paint = () => {
    header.dataset.theme = theme;
    logo.setAttribute("src", theme === "dark" ? MARK_DARK : MARK_LIGHT);
    if (themeBtn) {
      themeBtn.textContent = theme === "dark" ? "☀" : "☾";
      const label = theme === "dark" ? t("Açık tema") : t("Koyu tema");
      themeBtn.title = label;
      themeBtn.setAttribute("aria-label", label);
    }
  };
  /**
   * Applies a theme to the bar; `notify` runs the page callback (false when the page is the caller).
   * @param {string} next
   * @param {boolean} [notify]
   */
  const setTheme = (next, notify = true) => {
    theme = next === "dark" ? "dark" : "light";
    paint();
    if (opts.theme && opts.theme.persist !== false) rememberTheme(theme);
    if (notify && opts.theme && opts.theme.onChange) opts.theme.onChange(theme);
  };
  if (opts.theme !== false) {
    themeBtn =
      /** @type {HTMLButtonElement} */ (h("button", { class: "cv-nav-theme", type: "button" }));
    themeBtn.addEventListener("click", () => setTheme(theme === "dark" ? "light" : "dark"));
  }

  /** Every label that depends on the language, in the language set by `lang`. */
  const label = () => {
    t = translator(lang);
    if (version) version.title = t("Sürüm");
    links.setAttribute("aria-label", t("Site bölümleri"));
    for (const a of links.querySelectorAll("a[data-section]")) {
      const s = SECTIONS.find((x) => x.id === /** @type {HTMLElement} */ (a).dataset.section);
      if (s) a.textContent = t(s.label);
    }
    menu.setAttribute("aria-label", t("Menü"));
    paintLang();
    paint();
  };
  label();

  header.append(left, brand, title, center, links, right, menu);
  if (langBox) header.append(langBox);
  if (themeBtn) header.append(themeBtn);
  for (const slot of [left, center, right]) if (!slot.childElementCount) slot.remove();

  // Compact mode: narrow viewport, or the full row would not fit (pages with many controls).
  const COMPACT_BELOW = 900;
  // Two steps: first drop the page title, then collapse the section links behind the menu.
  const overflows = () => header.scrollWidth > header.clientWidth + 1;
  const fit = () => {
    header.classList.remove("cv-nav-compact", "cv-nav-no-title");
    const narrow = header.clientWidth < COMPACT_BELOW;
    if (!narrow && overflows()) header.classList.add("cv-nav-no-title");
    if (narrow || overflows()) header.classList.add("cv-nav-compact");
    else {
      header.classList.remove("cv-nav-open");
      menu.setAttribute("aria-expanded", "false");
    }
  };
  if (typeof ResizeObserver === "function") new ResizeObserver(fit).observe(header);
  else addEventListener("resize", fit);
  queueMicrotask(fit);

  return {
    el: header,
    themeBtn,
    /** The language menu's button (null with `onLang: false`). */
    langBtn,
    /** The language listbox; one `li[data-lang]` per entry of LANGUAGES. */
    langList,
    fit,
    get lang() {
      return lang;
    },
    get theme() {
      return theme;
    },
    setTheme,
    setTitle,
    /**
     * Re-labels the bar in place (the docs portal switches without a reload). The page loads the
     * language's dictionary first (`loadMessages`).
     * @param {string} next
     */
    setLang(next) {
      if (!isLang(next)) return;
      lang = next;
      label();
    },
  };
}

/**
 * Pages that give <body> a margin keep it for their content; the bar still spans the full width.
 * @param {HTMLElement} bar
 */
function bleed(bar) {
  const apply = () => {
    const cs = getComputedStyle(document.body);
    const [t, r, l] = [cs.marginTop, cs.marginRight, cs.marginLeft];
    if (t === "0px" && r === "0px" && l === "0px") {
      bar.style.margin = "";
      return;
    }
    bar.style.margin = `-${t} -${r} ${t} -${l}`;
  };
  apply();
  addEventListener("resize", apply);
}

/**
 * Builds the bar and puts it in place: into `target` (selector or element) or, when omitted,
 * as the first child of <body>. Returns the nav handle; the page's initial theme is `nav.theme`.
 * @param {string|HTMLElement|null|undefined} target
 * @param {NavOptions} [opts]
 */
export function mountNav(target, opts = {}) {
  const nav = createNav(opts);
  const host = typeof target === "string" ? document.querySelector(target) : target;
  if (host) host.replaceWith(nav.el);
  else document.body.prepend(nav.el);
  if (!host) bleed(nav.el);
  return nav;
}
