// Codlook VIZ developer portal: hash router, markdown pages, live examples, search, theme. The
// shell (header, sidebar, breadcrumbs, TOC) is plain DOM built with the core `el()` helper; every
// example, schema table, gallery card and KPI on the pages is rendered by the library itself.
import {
  applyTheme,
  BASE_SCHEMA,
  CURRENT_SPEC_VERSION,
  listComponents,
  listThemes,
  render,
  resolveComponent,
  resolveDataSource,
  VERSION,
} from "../../src/index.js";
import { el } from "../../src/core/dom.js";
import { createNav, THEME_KEY } from "./nav.js";
import { detectLang, languageName, loadMessages, rememberLang, translate } from "./i18n.js";
import { parseMarkdown } from "./markdown.js";
import { renderBlocks } from "./md-dom.js";
import {
  GROUPS,
  hasLanguage,
  HOME_PAGE,
  neighbours,
  pageById,
  pageForSource,
  PAGES,
  pageTitle,
  sourcesFor,
} from "./pages.js";
import { buildIndex, search } from "./search.js";
import { createLive, destroyLiveIn, liveBlocks } from "./live.js";
import { presetById, presets } from "./presets.js";

/** @typedef {import("./pages.js").Page} Page */
/** @typedef {{ get(): string, set(hash: string): void, subscribe(fn: () => void): () => void }} Router */

/** Router over `location.hash`. @returns {Router} */
export function hashRouter() {
  return {
    get: () => location.hash,
    set: (hash) => {
      if (location.hash !== hash) location.hash = hash;
    },
    subscribe(fn) {
      addEventListener("hashchange", fn);
      return () => removeEventListener("hashchange", fn);
    },
  };
}

/** In-memory router for tests. @param {string} [initial] @returns {Router} */
export function memoryRouter(initial = "") {
  let hash = initial;
  /** @type {Set<() => void>} */
  const subs = new Set();
  return {
    get: () => hash,
    set(next) {
      if (next === hash) return;
      hash = next;
      for (const fn of subs) fn();
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

/**
 * Parses `#/page/anchor?key=value` into its parts.
 * @param {string} hash
 */
export function parseRoute(hash) {
  const raw = hash.replace(/^#\/?/, "");
  const [pathPart, queryPart = ""] = raw.split("?");
  const [page = "", ...rest] = pathPart.split("/").filter(Boolean);
  return { page: page || HOME_PAGE, anchor: rest.join("/"), query: new URLSearchParams(queryPart) };
}

/** @param {string} text */
export function encodeSpec(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** @param {string} encoded */
export function decodeSpec(encoded) {
  const bin = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

const HANDOFF_KEY = "codlook-viz:docs:playground";

/**
 * @typedef {{
 *   baseUrl: string,
 *   router?: Router,
 *   theme?: string,
 *   lang?: import("./pages.js").Lang,
 *   setTitle?: boolean,
 *   fetch?: typeof fetch,
 * }} PortalOptions
 */

export class Portal {
  /**
   * @param {HTMLElement} root
   * @param {PortalOptions} opts
   */
  constructor(root, opts) {
    this.root = root;
    this.opts = opts;
    this.baseUrl = opts.baseUrl;
    this.router = opts.router ?? hashRouter();
    this.fetchFn = opts.fetch ?? ((url) => fetch(url));
    /** @type {Map<string, Promise<string>>} */
    this.sources = new Map();
    /** @type {import("./search.js").SearchIndex|null} */
    this.index = null;
    /** @type {Set<import("../../src/core/render.js").Handle>} */
    this.pageHandles = new Set();
    /** @type {Page|undefined} */
    this.currentPage = undefined;
    /** @type {IntersectionObserver|null} */
    this.spy = null;
    this.loadToken = 0;
    this.theme = opts.theme ?? this.storedTheme();
    /** @type {import("./pages.js").Lang} */
    this.lang = opts.lang ?? this.storedLang();
    if (opts.setTitle !== false) this.root.ownerDocument.documentElement.lang = this.lang;
    const r = this.root;
    r.classList.add("dp");
    this.menuBtn = el("button", {
      class: "dp-menu",
      attrs: { type: "button", "aria-label": this.t("Menü") },
      text: "☰",
    });
    this.menuBtn.addEventListener("click", () => r.classList.toggle("dp-side-open"));
    this.searchBtn = el("button", {
      class: "dp-search-btn",
      attrs: { type: "button" },
      children: [el("span", { text: this.t("Ara…") }), el("kbd", { text: "Ctrl K" })],
    });
    this.searchBtn.addEventListener("click", () => this.openSearch());
    // One site-wide bar: brand, section links, language and theme switches come from nav.js; the
    // portal adds its sidebar toggle and search in the slots and switches language in place.
    this.nav = createNav({
      active: "docs",
      lang: this.lang,
      onLang: (lang) => this.setLang(lang).catch((err) => this.showError(err)),
      className: "dp-header",
      brandHref: `#/${HOME_PAGE}`,
      left: [this.menuBtn],
      center: [this.searchBtn],
      theme: {
        initial: this.theme,
        persist: false,
        onChange: (theme) => this.applyTheme(theme, true),
      },
    });
    this.themeBtn = /** @type {HTMLButtonElement} */ (this.nav.themeBtn);
    const header = this.nav.el;

    this.side = el("aside", { class: "dp-side", children: [this.buildNav()] });
    this.crumbs = el("nav", { class: "dp-crumbs", attrs: { "aria-label": this.t("Konum") } });
    this.article = el("article", { class: "dp-article" });
    this.pager = el("nav", { class: "dp-pager", attrs: { "aria-label": this.t("Sayfalar") } });
    this.main = el("main", { class: "dp-main", children: [this.crumbs, this.article, this.pager] });
    this.toc = el("aside", { class: "dp-toc" });
    const layout = el("div", { class: "dp-layout", children: [this.side, this.main, this.toc] });
    this.footerNote = el("span", {
      text: this.t(
        "Bu site Codlook VIZ'in kendi bileşenleriyle çizilir: her örnek, tablo ve KPI gerçek render() çağrısıdır.",
      ),
    });
    const footer = el("footer", {
      class: "dp-footer",
      children: [
        el("span", { text: `Codlook VIZ v${VERSION} · Spec v${CURRENT_SPEC_VERSION} · MIT` }),
        this.footerNote,
      ],
    });
    this.searchInput = /** @type {HTMLInputElement} */ (el("input", {
      attrs: {
        type: "search",
        placeholder: this.t("Belgelerde ara (ör. candlestick, pagination, KDV)"),
        "aria-label": this.t("Ara…"),
      },
    }));
    this.searchResults = el("ul", { class: "dp-results" });
    this.searchHint = el("div", {
      class: "dp-search-hint",
      text: this.t("Yazmaya başlayın; ↑ ↓ ile gezin, Enter ile açın, Esc ile kapatın."),
    });
    this.dialog = this.buildSearchDialog();
    r.append(header, layout, footer, this.dialog);
    r.addEventListener("click", (e) => {
      const a = /** @type {HTMLElement} */ (e.target).closest("a");
      if (
        a && a.getAttribute("href")?.startsWith("#/") && this.router !== undefined &&
        !(this.router.get() === location.hash && this.opts.router === undefined)
      ) {
        // Memory router (tests): emulate navigation without touching location.
        e.preventDefault();
        this.router.set(a.getAttribute("href") ?? "");
      }
      if (a && this.side.contains(a)) r.classList.remove("dp-side-open");
    });
    this.applyTheme(this.theme);
    this.unsubscribe = this.router.subscribe(() => this.navigate());
    this.onKey = (/** @type {KeyboardEvent} */ e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        this.openSearch();
      }
    };
    root.ownerDocument.addEventListener("keydown", this.onKey);
    /** @type {Promise<void>} Resolves when the first page is rendered. */
    // Expression functions (money, vatAmount, …) register when the finance module loads; the
    // component registry loads modules lazily by `type`, so a chart or table that only *uses*
    // finance functions would otherwise hit UNKNOWN_FUNCTION. The docs load it up front.
    this.ready = import("../../src/finance/index.js").then(() => this.navigate());
  }

  storedTheme() {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored) return stored;
    } catch { /* storage may be unavailable */ }
    return matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  // ---------------------------------------------------------------- language

  /**
   * A Turkish source string of the shell in the current language (`docs/i18n/<lang>.json`).
   * @param {string} source
   * @param {import("../../src/core/i18n.js").Params} [params]
   */
  t(source, params) {
    return translate(this.lang, source, params);
  }

  /** Stored preference, else `?lang=` of the page URL, else Turkish. */
  storedLang() {
    return detectLang();
  }

  /**
   * Switches the portal language: its dictionary is loaded, then shell strings, sidebar titles,
   * search index and the current page are rebuilt; the choice is remembered.
   * @param {import("./pages.js").Lang} lang
   */
  async setLang(lang) {
    if (lang === this.lang) return;
    await loadMessages(lang, this.opts.fetch);
    this.lang = lang;
    rememberLang(lang);
    if (this.opts.setTitle !== false) this.root.ownerDocument.documentElement.lang = lang;
    this.index = null;
    this.menuBtn.setAttribute("aria-label", this.t("Menü"));
    this.searchBtn.firstElementChild &&
      (this.searchBtn.firstElementChild.textContent = this.t("Ara…"));
    this.footerNote.textContent = this.t(
      "Bu site Codlook VIZ'in kendi bileşenleriyle çizilir: her örnek, tablo ve KPI gerçek render() çağrısıdır.",
    );
    this.searchInput.placeholder = this.t("Belgelerde ara (ör. candlestick, pagination, KDV)");
    this.searchInput.setAttribute("aria-label", this.t("Ara…"));
    this.searchHint.textContent = this.t(
      "Yazmaya başlayın; ↑ ↓ ile gezin, Enter ile açın, Esc ile kapatın.",
    );
    this.crumbs.setAttribute("aria-label", this.t("Konum"));
    this.pager.setAttribute("aria-label", this.t("Sayfalar"));
    this.themeBtn.title = this.theme === "dark" ? this.t("Açık tema") : this.t("Koyu tema");
    this.nav.setLang(lang);
    this.side.replaceChildren(this.buildNav());
    this.markActive(this.currentPage);
    this.currentPage = undefined; // force a reload of the page in the new language
    this.navigate().catch(() => {});
  }

  /**
   * Replaces the article with an error box (a dictionary that failed to load, a switch that
   * failed); nothing is swallowed.
   * @param {unknown} err
   */
  showError(err) {
    this.article.replaceChildren(
      el("div", {
        class: "dp-error",
        children: [
          el("h1", { text: this.t("Sayfa yüklenemedi") }),
          el("p", { text: String(/** @type {Error} */ (err).message ?? err) }),
        ],
      }),
    );
  }

  // ---------------------------------------------------------------- shell

  buildNav() {
    const nav = el("nav", { attrs: { "aria-label": this.t("Belgeler") } });
    for (const g of GROUPS) {
      const list = el("ul");
      for (const p of g.pages) {
        list.append(
          el("li", {
            children: [
              el("a", {
                attrs: { href: `#/${p.id}`, "data-page": p.id },
                text: this.t(p.title),
              }),
            ],
          }),
        );
      }
      nav.append(
        el("section", {
          class: "dp-group",
          children: [el("h3", { text: this.t(g.title) }), list],
        }),
      );
    }
    return nav;
  }

  buildSearchDialog() {
    const dialog = /** @type {HTMLDialogElement} */ (el("dialog", { class: "dp-search" }));
    const box = el("div", {
      class: "dp-search-box",
      children: [this.searchInput, this.searchResults, this.searchHint],
    });
    dialog.append(box);
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
    this.searchInput.addEventListener("input", () => this.runSearch());
    this.searchInput.addEventListener("keydown", (e) => {
      const items = [...this.searchResults.querySelectorAll("li")];
      const active = items.findIndex((li) => li.classList.contains("active"));
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const next = e.key === "ArrowDown"
          ? Math.min(items.length - 1, active + 1)
          : Math.max(0, active - 1);
        items.forEach((li, i) => li.classList.toggle("active", i === next));
        items[next]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        const target = items[active >= 0 ? active : 0]?.querySelector("a");
        if (target) {
          this.router.set(target.getAttribute("href") ?? "");
          dialog.close();
        }
      }
    });
    return dialog;
  }

  // ---------------------------------------------------------------- theme

  /**
   * @param {string} theme
   * @param {boolean} [persist]
   */
  applyTheme(theme, persist = false) {
    this.theme = theme;
    applyTheme(this.root, theme);
    this.root.dataset.theme = theme;
    this.nav.setTheme(theme, false);
    this.themeBtn.title = theme === "dark" ? this.t("Açık tema") : this.t("Koyu tema");
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch { /* ignore */ }
    }
    for (const block of liveBlocks) if (this.root.contains(block.container)) block.setTheme(theme);
    for (const h of this.pageHandles) h.update({ theme });
  }

  // ---------------------------------------------------------------- sources

  /**
   * Loads a markdown source relative to the portal base (cached).
   * @param {string} source
   */
  loadSource(source) {
    const url = new URL(source, this.baseUrl).href;
    let p = this.sources.get(url);
    if (!p) {
      p = this.fetchFn(url).then((res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${source}`);
        return res.text();
      });
      p.catch(() => this.sources.delete(url));
      this.sources.set(url, p);
    }
    return p;
  }

  // ---------------------------------------------------------------- navigation

  async navigate() {
    const route = parseRoute(this.router.get());
    const page = pageById(route.page);
    const token = ++this.loadToken;
    if (!page) {
      this.showNotFound(route.page);
      return;
    }
    const samePage = this.currentPage?.id === page.id && this.article.childElementCount > 0 &&
      page.kind !== "playground";
    if (!samePage) {
      this.currentPage = page;
      this.markActive(page);
      this.renderCrumbs(page);
      this.renderPager(page);
      if (this.opts.setTitle !== false) {
        document.title = `${pageTitle(page, this.lang)} · Codlook VIZ Docs`;
      }
      this.article.replaceChildren(el("p", { class: "dp-loading", text: this.t("Yükleniyor…") }));
      try {
        const { markdown, fallback, shown } = await this.loadPage(page);
        if (token !== this.loadToken) return;
        this.clearPage();
        const { blocks, headings } = parseMarkdown(markdown);
        const frag = renderBlocks(blocks, this.renderOptions(page));
        this.article.replaceChildren(frag);
        if (fallback) {
          this.article.prepend(
            el("p", {
              class: "dp-notice",
              attrs: { role: "note" },
              text: this.t("Bu sayfanın çevirisi henüz yok; {0} sürümü gösteriliyor.", [
                languageName(shown),
              ]),
            }),
          );
        }
        if (page.kind === "playground") this.article.append(this.buildPlayground(route.query));
        this.renderToc(headings);
      } catch (err) {
        if (token !== this.loadToken) return;
        this.article.replaceChildren(
          el("div", {
            class: "dp-error",
            children: [
              el("h1", { text: this.t("Sayfa yüklenemedi") }),
              el("p", { text: String(/** @type {Error} */ (err).message) }),
            ],
          }),
        );
      }
    }
    this.scrollTo(route.anchor);
  }

  /**
   * Markdown of a page in the current language; pages without a version in that language (root
   * files, or a guide whose translation is missing) fall back to the English, then the Turkish
   * source. `shown` is the language of the markdown served.
   * @param {Page} page
   * @returns {Promise<{ markdown: string, fallback: boolean, shown: string }>}
   */
  async loadPage(page) {
    const candidates = hasLanguage(page, this.lang) ? sourcesFor(page, this.lang) : [page.source];
    for (const [i, source] of candidates.entries()) {
      const last = i === candidates.length - 1;
      try {
        const markdown = await this.loadSource(source);
        const shown = source === page.source ? "tr" : (source.match(/\.(\w+)\.md$/)?.[1] ?? "tr");
        return { markdown, fallback: shown !== this.lang, shown };
      } catch (err) {
        if (last || !/^404 /.test(String(/** @type {Error} */ (err).message))) throw err;
      }
    }
    throw new Error(`${page.id}: no source`);
  }

  clearPage() {
    destroyLiveIn(this.article);
    for (const h of this.pageHandles) h.destroy();
    this.pageHandles.clear();
    this.spy?.disconnect();
    this.spy = null;
  }

  /** @param {string} anchor */
  scrollTo(anchor) {
    const target = anchor ? this.article.querySelector(`#${CSS.escape(anchor)}`) : null;
    if (target) target.scrollIntoView({ block: "start" });
    else if (!anchor) this.root.ownerDocument.defaultView?.scrollTo({ top: 0 });
  }

  /** @param {string} id */
  showNotFound(id) {
    this.currentPage = undefined;
    this.markActive(undefined);
    this.clearPage();
    this.crumbs.replaceChildren();
    this.toc.replaceChildren();
    this.pager.replaceChildren();
    this.article.replaceChildren(
      el("div", {
        class: "dp-notfound",
        children: [
          el("h1", { text: this.t("Sayfa bulunamadı") }),
          el("p", {
            children: [
              "“",
              el("code", { text: id }),
              this.t("” adında bir belge yok. "),
              el("a", { attrs: { href: `#/${HOME_PAGE}` }, text: this.t("Girişe dön") }),
            ],
          }),
        ],
      }),
    );
  }

  /** @param {Page|undefined} page */
  markActive(page) {
    for (const a of this.side.querySelectorAll("a[data-page]")) {
      const active = a.getAttribute("data-page") === page?.id;
      a.classList.toggle("active", active);
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
  }

  /** @param {Page} page */
  renderCrumbs(page) {
    this.crumbs.replaceChildren(
      el("a", { attrs: { href: `#/${HOME_PAGE}` }, text: this.t("Belgeler") }),
      el("span", { class: "dp-sep", text: "›" }),
      el("span", { text: this.t(page.group) }),
      el("span", { class: "dp-sep", text: "›" }),
      el("span", {
        class: "dp-current",
        attrs: { "aria-current": "page" },
        text: pageTitle(page, this.lang),
      }),
    );
  }

  /** @param {Page} page */
  renderPager(page) {
    const { prev, next } = neighbours(page.id);
    this.pager.replaceChildren(
      prev
        ? el("a", {
          class: "dp-prev",
          attrs: { href: `#/${prev.id}` },
          children: [
            el("small", { text: this.t("Önceki") }),
            el("span", { text: pageTitle(prev, this.lang) }),
          ],
        })
        : el("span"),
      next
        ? el("a", {
          class: "dp-next",
          attrs: { href: `#/${next.id}` },
          children: [
            el("small", { text: this.t("Sonraki") }),
            el("span", { text: pageTitle(next, this.lang) }),
          ],
        })
        : el("span"),
    );
  }

  /** @param {{ level: number, text: string, id: string }[]} headings */
  renderToc(headings) {
    const items = headings.filter((h) => h.level === 2 || h.level === 3);
    this.toc.replaceChildren();
    if (items.length < 2) return;
    const list = el("ul");
    for (const h of items) {
      list.append(
        el("li", {
          class: `dp-toc-${h.level}`,
          children: [
            el("a", {
              attrs: { href: `#/${this.currentPage?.id}/${h.id}`, "data-anchor": h.id },
              text: h.text,
            }),
          ],
        }),
      );
    }
    this.toc.append(el("h4", { text: this.t("Bu sayfada") }), list);
    if (typeof IntersectionObserver === "undefined") return;
    const links = new Map(
      [...list.querySelectorAll("a")].map((a) => [a.getAttribute("data-anchor"), a]),
    );
    this.spy = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        for (const a of links.values()) a.classList.remove("active");
        links.get(e.target.id)?.classList.add("active");
      }
    }, { rootMargin: "0px 0px -70% 0px" });
    for (const h of items) {
      const node = this.article.querySelector(`#${CSS.escape(h.id)}`);
      if (node) this.spy.observe(node);
    }
  }

  // ---------------------------------------------------------------- markdown hooks

  /**
   * @param {Page} page
   * @returns {import("./md-dom.js").RenderOptions}
   */
  renderOptions(page) {
    const sourceUrl = new URL(page.source, this.baseUrl);
    return {
      resolveLink: (href) => this.resolveLink(href, page, sourceUrl),
      codeBlock: (lang, meta, text) => this.customBlock(lang, meta, text, page, sourceUrl),
      lang: this.lang,
    };
  }

  /**
   * @param {string} href
   * @param {Page} page
   * @param {URL} sourceUrl
   */
  resolveLink(href, page, sourceUrl) {
    if (href.startsWith("#/")) return { href, external: false };
    if (href.startsWith("#")) return { href: `#/${page.id}/${href.slice(1)}`, external: false };
    if (/^(https?:|mailto:)/.test(href)) return { href, external: true };
    const [path, anchor] = href.split("#");
    if (/\.md$/i.test(path)) {
      const target = pageForSource(path) ??
        PAGES.find((p) => p.source.endsWith(`/${path.split("/").pop()}`));
      if (target) return { href: `#/${target.id}${anchor ? `/${anchor}` : ""}`, external: false };
    }
    return { href: new URL(href, sourceUrl).href, external: true };
  }

  /**
   * Custom fences: `json live`, `cv-schema`, `cv-include`, `cv-components`, `cv-vendors`,
   * `cv-gallery`, `cv-version`. Anything else falls back to a plain code block.
   * @param {string} lang
   * @param {string} meta
   * @param {string} text
   * @param {Page} page
   * @param {URL} sourceUrl
   * @returns {Element|null}
   */
  customBlock(lang, meta, text, page, sourceUrl) {
    const flags = meta.split(/\s+/).filter(Boolean);
    if (lang === "json" && flags.includes("live")) {
      const height = Number(flags.find((f) => f.startsWith("height="))?.slice(7)) || undefined;
      const container = el("div", { class: "dp-live" });
      createLive(container, {
        spec: text,
        theme: this.theme,
        lang: this.lang,
        height,
        layout: flags.includes("stack") ? "stack" : "split",
        onOpenPlayground: (specText) => this.openPlayground(specText),
      });
      return container;
    }
    if (lang === "cv-schema") {
      return this.deferred((box) => this.renderSchemaTable(box, meta.trim()));
    }
    if (lang === "cv-include") {
      return this.deferred((box) => this.renderInclude(box, meta.trim(), page, sourceUrl));
    }
    if (lang === "cv-components") return this.deferred((box) => this.renderComponentGallery(box));
    if (lang === "cv-vendors") return this.deferred((box) => this.renderVendors(box));
    if (lang === "cv-gallery") return this.renderGallery(text, sourceUrl);
    if (lang === "cv-version") return this.renderVersionBlock();
    return null;
  }

  /**
   * Async block: shows a placeholder, fills it when ready and shows errors instead of hiding them.
   * @param {(box: HTMLElement) => Promise<void>} fill
   */
  deferred(fill) {
    const box = el("div", {
      class: "dp-block",
      children: [el("p", { class: "dp-loading", text: "Yükleniyor…" })],
    });
    fill(box).catch((err) => {
      box.replaceChildren(
        el("div", {
          class: "cv-error",
          text: `Blok yüklenemedi: ${/** @type {Error} */ (err).message}`,
        }),
      );
    });
    return box;
  }

  /**
   * Mounts a spec into `box` with the current theme and tracks the handle.
   * @param {HTMLElement} box
   * @param {Record<string, unknown>} spec
   */
  mount(box, spec) {
    box.replaceChildren();
    const handle = render(box, spec, { theme: this.theme });
    this.pageHandles.add(handle);
    handle.ready.catch(() => {});
    return handle;
  }

  /**
   * Property table generated from the live JSON schema of a component / datasource / base spec.
   * @param {HTMLElement} box
   * @param {string} name
   */
  async renderSchemaTable(box, name) {
    const schema = await schemaFor(name);
    const rows = schemaRows(schema);
    this.mount(box, {
      type: "table",
      data: rows,
      columns: [
        { field: "key", header: this.t("Özellik"), width: 220, pinned: "left" },
        { field: "type", header: this.t("Tür"), width: 150 },
        { field: "default", header: this.t("Varsayılan"), width: 130 },
        { field: "enum", header: this.t("Değerler"), width: 220, wrap: true },
        { field: "description", header: this.t("Açıklama"), wrap: true },
      ],
      searchable: true,
      compact: true,
      pagination: false,
      sortable: true,
      emptyText: this.t("Bu şemanın tanımlı özelliği yok."),
      virtual: rows.length > 60,
      height: rows.length > 60 ? 520 : undefined,
    });
    box.classList.add("dp-schema");
  }

  /**
   * @param {HTMLElement} box
   * @param {string} path
   * @param {Page} page
   * @param {URL} sourceUrl
   */
  async renderInclude(box, path, page, sourceUrl) {
    const url = new URL(path, sourceUrl);
    const text = await this.loadSource(url.href);
    const { blocks } = parseMarkdown(text);
    const nested = { ...page, source: url.href };
    box.replaceChildren(
      renderBlocks(blocks, { ...this.renderOptions(nested), headingLinks: false }),
    );
    box.classList.add("dp-include");
  }

  /** @param {HTMLElement} box */
  async renderComponentGallery(box) {
    const types = listComponents();
    const grid = el("div", { class: "dp-cards" });
    for (const type of types) {
      /** @type {string} */
      let description;
      try {
        description = (await resolveComponent(type)).description ?? "";
      } catch (err) {
        description = `Yüklenemedi: ${/** @type {Error} */ (err).message}`;
      }
      const sample = GALLERY_SAMPLES[type];
      const card = el("div", {
        class: "dp-card",
        attrs: { "data-type": type },
        children: [
          el("h3", { children: [el("code", { text: type })] }),
          el("p", { text: description }),
        ],
      });
      if (sample) {
        const target = el("div", { class: "dp-card-demo" });
        card.append(target);
        this.mount(target, sample);
      }
      grid.append(card);
    }
    box.replaceChildren(grid);
  }

  /** @param {HTMLElement} box */
  async renderVendors(box) {
    const res = await this.fetchFn(new URL("../vendor/manifest.json", this.baseUrl).href);
    if (!res.ok) throw new Error(`vendor/manifest.json ${res.status}`);
    const manifest = await res.json();
    const entries =
      /** @type {Record<string, any>[]} */ (Array.isArray(manifest)
        ? manifest
        : manifest.packages ?? manifest.entries ?? Object.values(manifest));
    const rows = entries.filter((e) => e && typeof e === "object" && e.name).map((e) => ({
      name: e.name,
      version: e.version,
      license: e.license,
      usedBy: Array.isArray(e.usedBy) ? e.usedBy.join(", ") : e.usedBy ?? e.module ?? "",
    }));
    this.mount(box, {
      type: "table",
      data: rows,
      columns: [
        { field: "name", header: this.t("Paket") },
        { field: "version", header: this.t("Sürüm"), width: 140 },
        { field: "license", header: this.t("Lisans"), width: 140 },
        { field: "usedBy", header: this.t("Kullanan modül") },
      ],
      compact: true,
      pagination: false,
    });
  }

  /**
   * Link cards (JSON array in the fence) rendered as a `row` of sanitized `html` components.
   * @param {string} text
   * @param {URL} sourceUrl
   */
  renderGallery(text, sourceUrl) {
    const box = el("div", { class: "dp-gallery" });
    /** @type {{ title: string, description?: string, href: string, tags?: string[] }[]} */
    let cards;
    try {
      cards = JSON.parse(text);
    } catch (err) {
      box.append(
        el("div", {
          class: "cv-error",
          text: `Galeri JSON hatası: ${/** @type {Error} */ (err).message}`,
        }),
      );
      return box;
    }
    const esc = (/** @type {string} */ s) =>
      s.replace(
        /[&<>"]/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
      );
    const components = cards.map((c) => {
      const resolved = this.resolveLink(c.href, /** @type {Page} */ (this.currentPage), sourceUrl);
      const tags = (c.tags ?? []).map((t) => `<span class="dp-tag">${esc(t)}</span>`).join(" ");
      return {
        type: "html",
        class: "dp-gallery-card",
        html: `<h3><a href="${esc(resolved.href)}"${
          resolved.external ? ' target="_blank" rel="noopener"' : ""
        }>${esc(c.title)}</a></h3><p>${esc(c.description ?? "")}</p><div>${tags}</div>`,
      };
    });
    this.mount(box, { type: "row", minColumnWidth: 240, components });
    return box;
  }

  /** KPI strip with real numbers from the running library. */
  renderVersionBlock() {
    const box = el("div", { class: "dp-version-block" });
    this.mount(box, {
      type: "row",
      components: [
        { type: "stat", label: this.t("Kütüphane sürümü"), value: VERSION, format: "text" },
        { type: "stat", label: this.t("JSON spec sürümü"), value: CURRENT_SPEC_VERSION },
        { type: "stat", label: this.t("Kayıtlı bileşen türü"), value: listComponents().length },
        { type: "stat", label: this.t("Yerleşik tema"), value: listThemes().length },
      ],
    });
    return box;
  }

  // ---------------------------------------------------------------- playground

  /** @param {string} specText */
  openPlayground(specText) {
    try {
      sessionStorage.setItem(HANDOFF_KEY, specText);
    } catch { /* ignore */ }
    this.router.set("#/playground");
    if (this.currentPage?.id === "playground") this.navigate();
  }

  /** @param {URLSearchParams} query */
  buildPlayground(query) {
    let initial = "";
    const encoded = query.get("spec");
    if (encoded) {
      try {
        initial = decodeSpec(encoded);
      } catch {
        initial = "";
      }
    }
    if (!initial) {
      try {
        initial = sessionStorage.getItem(HANDOFF_KEY) ?? "";
        sessionStorage.removeItem(HANDOFF_KEY);
      } catch { /* ignore */ }
    }
    const list = presets(this.lang);
    const preset = presetById(query.get("preset") ?? "", this.lang) ?? list[0];
    if (!initial) initial = JSON.stringify(preset.spec, null, 2);

    const select = /** @type {HTMLSelectElement} */ (el("select", {
      class: "dp-select",
      attrs: { "aria-label": this.t("Hazır örnek") },
    }));
    select.append(el("option", { attrs: { value: "" }, text: this.t("Hazır örnek seç…") }));
    for (const p of list) select.append(el("option", { attrs: { value: p.id }, text: p.title }));
    const modeJson = el("button", {
      class: "dp-seg active",
      attrs: { type: "button", "data-mode": "json" },
      text: "JSON",
    });
    const modeDesigner = el("button", {
      class: "dp-seg",
      attrs: { type: "button", "data-mode": "designer" },
      text: "Designer",
    });
    const share = el("button", {
      class: "lv-btn",
      attrs: { type: "button" },
      text: this.t("Bağlantıyı kopyala"),
    });
    const status = el("span", { class: "dp-pg-status" });
    const toolbar = el("div", {
      class: "dp-pg-toolbar",
      children: [
        select,
        el("span", { class: "dp-segs", children: [modeJson, modeDesigner] }),
        share,
        status,
      ],
    });
    const liveBox = el("div", { class: "dp-live dp-pg-live" });
    const designerBox = el("div", { class: "dp-pg-designer", attrs: { hidden: "" } });
    const wrap = el("section", {
      class: "dp-playground",
      children: [toolbar, liveBox, designerBox],
    });
    const live = createLive(liveBox, {
      spec: initial,
      theme: this.theme,
      lang: this.lang,
      height: 420,
      debounceMs: 250,
    });
    /** @type {import("../../src/core/render.js").Handle|null} */
    let designer = null;

    select.addEventListener("change", () => {
      const p = presetById(select.value, this.lang);
      if (!p) return;
      const text = JSON.stringify(p.spec, null, 2);
      if (designer) {
        /** @type {any} */ (designer.instance).setDocument(p.spec, { label: "Hazır örnek" });
      } else live.setText(text);
    });
    share.addEventListener("click", async () => {
      const text = designer
        ? JSON.stringify(/** @type {any} */ (designer.instance).getDocument())
        : live.text;
      const url = new URL(location.href);
      url.hash = `#/playground?spec=${encodeSpec(text)}`;
      try {
        await navigator.clipboard.writeText(url.href);
        status.textContent = this.t("Bağlantı kopyalandı");
      } catch {
        status.textContent = url.href;
      }
      setTimeout(() => (status.textContent = ""), 2500);
    });
    const setMode = (/** @type {"json"|"designer"} */ mode) => {
      modeJson.classList.toggle("active", mode === "json");
      modeDesigner.classList.toggle("active", mode === "designer");
      if (mode === "designer") {
        let doc;
        try {
          doc = JSON.parse(live.text);
        } catch (err) {
          status.textContent = `Önce JSON'u düzeltin: ${/** @type {Error} */ (err).message}`;
          return;
        }
        liveBox.hidden = true;
        designerBox.hidden = false;
        designerBox.replaceChildren();
        designer = render(designerBox, {
          type: "designer",
          document: doc,
          height: 640,
          storage: undefined,
        }, { theme: this.theme });
        this.pageHandles.add(designer);
        designer.ready.catch(() => {});
      } else {
        if (designer) {
          const doc = /** @type {any} */ (designer.instance).getDocument();
          this.pageHandles.delete(designer);
          designer.destroy();
          designer = null;
          live.setText(JSON.stringify(doc, null, 2));
        }
        designerBox.hidden = true;
        liveBox.hidden = false;
      }
    };
    modeJson.addEventListener("click", () => setMode("json"));
    modeDesigner.addEventListener("click", () => setMode("designer"));
    return wrap;
  }

  // ---------------------------------------------------------------- search

  async ensureIndex() {
    if (this.index) return this.index;
    const docs = await Promise.all(
      PAGES.map(async (p) => ({
        id: p.id,
        title: pageTitle(p, this.lang),
        group: this.t(p.group),
        markdown: await this.loadPage(p).then((r) => r.markdown).catch(() => ""),
      })),
    );
    this.index = buildIndex(docs);
    return this.index;
  }

  openSearch() {
    if (!this.dialog.open) this.dialog.showModal();
    this.searchInput.value = "";
    this.searchResults.replaceChildren();
    this.searchHint.hidden = false;
    this.searchInput.focus();
    this.ensureIndex().catch((err) => {
      this.searchHint.textContent = `${this.t("Dizin oluşturulamadı")}: ${
        /** @type {Error} */ (err).message
      }`;
    });
  }

  async runSearch() {
    const q = this.searchInput.value.trim();
    const index = await this.ensureIndex();
    if (q !== this.searchInput.value.trim()) return;
    const results = search(index, q, 12);
    this.searchResults.replaceChildren();
    this.searchHint.hidden = Boolean(q);
    if (q && !results.length) {
      this.searchResults.append(
        el("li", { class: "dp-noresult", text: this.t("“{0}” için sonuç yok.", [q]) }),
      );
      return;
    }
    results.forEach((r, i) => {
      const href = `#/${r.page}${r.anchor ? `/${r.anchor}` : ""}`;
      const a = el("a", {
        attrs: { href },
        children: [
          el("span", {
            class: "dp-r-title",
            text: r.anchor ? `${r.title} › ${r.heading}` : r.title,
          }),
          el("span", { class: "dp-r-group", text: r.group }),
          el("span", { class: "dp-r-snippet", text: r.snippet }),
        ],
      });
      a.addEventListener("click", () => this.dialog.close());
      this.searchResults.append(el("li", { class: i === 0 ? "active" : "", children: [a] }));
    });
  }

  destroy() {
    this.unsubscribe();
    this.root.ownerDocument.removeEventListener("keydown", this.onKey);
    this.clearPage();
    this.root.replaceChildren();
    this.root.classList.remove("dp");
  }
}

/**
 * @param {HTMLElement} root
 * @param {PortalOptions} opts
 */
export function createPortal(root, opts) {
  return new Portal(root, opts);
}

// ---------------------------------------------------------------- schema helpers

/**
 * @param {string} name "base" | "<component type>" | "datasource:<kind>"
 * @returns {Promise<Record<string, any>>}
 */
export async function schemaFor(name) {
  if (name === "base") return BASE_SCHEMA;
  if (name.startsWith("datasource:")) {
    const def = await resolveDataSource(name.slice("datasource:".length));
    return def.schema ?? { properties: {} };
  }
  const def = await resolveComponent(name);
  return def.schema ?? { properties: {} };
}

/**
 * Flattens a JSON schema's properties (one nested level for objects and array items).
 * @param {Record<string, any>} schema
 * @param {string} [prefix]
 * @returns {{ key: string, type: string, default: string, enum: string, description: string }[]}
 */
export function schemaRows(schema, prefix = "") {
  /** @type {{ key: string, type: string, default: string, enum: string, description: string }[]} */
  const rows = [];
  const required = new Set(schema.required ?? []);
  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    const p = /** @type {Record<string, any>} */ (prop);
    const full = prefix + key;
    rows.push({
      key: full + (required.has(key) ? " *" : ""),
      type: typeLabel(p),
      default: p.default === undefined ? "" : JSON.stringify(p.default),
      enum: Array.isArray(p.enum)
        ? p.enum.map(String).join(", ")
        : p.const !== undefined
        ? `= ${JSON.stringify(p.const)}`
        : "",
      description: p.description ?? "",
    });
    if (!prefix) {
      if (p.properties) rows.push(...schemaRows(p, `${full}.`));
      else if (p.items?.properties) rows.push(...schemaRows(p.items, `${full}[].`));
      else if (Array.isArray(p.anyOf)) {
        for (const alt of p.anyOf) {
          if (alt?.items?.properties) rows.push(...schemaRows(alt.items, `${full}[].`));
        }
        for (const alt of p.anyOf) if (alt?.properties) rows.push(...schemaRows(alt, `${full}.`));
      }
    }
  }
  return rows;
}

/** @param {Record<string, any>} p
 * @returns {string} */
function typeLabel(p) {
  if (p.const !== undefined) return typeof p.const;
  if (Array.isArray(p.type)) return p.type.join(" | ");
  if (p.type === "array") {
    return `array<${
      p.items?.type ? (Array.isArray(p.items.type) ? p.items.type.join("|") : p.items.type) : "any"
    }>`;
  }
  if (p.type) return String(p.type);
  if (Array.isArray(p.anyOf)) {
    return [...new Set(p.anyOf.map((/** @type {any} */ a) => typeLabel(a)))].join(" | ");
  }
  if (Array.isArray(p.oneOf)) {
    return [...new Set(p.oneOf.map((/** @type {any} */ a) => typeLabel(a)))].join(" | ");
  }
  if (p.enum) return "enum";
  return "any";
}

const DEMO_ROWS = [
  { ay: "Oca", satis: 120, bolge: "Ege" },
  { ay: "Şub", satis: 180, bolge: "Marmara" },
  { ay: "Mar", satis: 150, bolge: "Ege" },
  { ay: "Nis", satis: 210, bolge: "Akdeniz" },
];

/** Small specs shown on the component gallery cards. @type {Record<string, Record<string, unknown>>} */
export const GALLERY_SAMPLES = {
  barcode: { type: "barcode", value: "CODLOOK-2026", format: "code128", height: 48 },
  chart: {
    type: "chart",
    chart: "bar",
    data: DEMO_ROWS,
    xField: "ay",
    yField: "satis",
    height: 160,
    legend: false,
  },
  table: {
    type: "table",
    data: DEMO_ROWS,
    columns: [{ field: "ay", header: "Ay" }, { field: "satis", header: "Satış", type: "number" }],
    compact: true,
    pagination: false,
    toolbar: false,
  },
  pivot: {
    type: "pivot",
    data: DEMO_ROWS,
    rows: "bolge",
    columns: "ay",
    values: [{ field: "satis", fn: "sum", header: "Satış" }],
    compact: true,
    toolbar: false,
    columnMenu: false,
  },
  stat: {
    type: "stat",
    data: DEMO_ROWS,
    label: "Toplam satış",
    field: "satis",
    fn: "sum",
    format: "currency",
  },
  text: {
    type: "text",
    data: DEMO_ROWS,
    text: "{{ count }} satır, toplam {{ format(sum(rows, 'satis'), 'number') }}",
  },
  html: {
    type: "html",
    html:
      "<p><strong>Temizlenmiş</strong> HTML: <em>yalnızca beyaz listedeki etiketler</em> kalır.</p>",
  },
  row: {
    type: "row",
    data: DEMO_ROWS,
    components: [{ type: "stat", label: "En yüksek", field: "satis", fn: "max" }, {
      type: "stat",
      label: "En düşük",
      field: "satis",
      fn: "min",
    }],
  },
  column: {
    type: "column",
    data: DEMO_ROWS,
    gap: 8,
    components: [{ type: "text", text: "Üst", as: "small" }, {
      type: "text",
      text: "Alt",
      as: "small",
    }],
  },
  map: {
    type: "map",
    height: 180,
    data: [{ lat: 41.01, lng: 28.98, ad: "İstanbul" }, { lat: 39.93, lng: 32.86, ad: "Ankara" }],
    latField: "lat",
    lngField: "lng",
    labelField: "ad",
    controls: { zoom: false },
  },
  report: {
    type: "report",
    title: "Mini rapor",
    data: DEMO_ROWS,
    page: { preview: false },
    showToolbar: false,
    components: [{ type: "stat", label: "Toplam", field: "satis", fn: "sum" }],
  },
  dashboard: {
    type: "dashboard",
    data: DEMO_ROWS,
    columns: 4,
    rowHeight: 40,
    toolbar: false,
    widgets: [{
      id: "a",
      x: 0,
      y: 0,
      w: 2,
      h: 2,
      component: { type: "stat", label: "Toplam", field: "satis", fn: "sum" },
    }, {
      id: "b",
      x: 2,
      y: 0,
      w: 2,
      h: 2,
      component: { type: "stat", label: "Kayıt", fn: "count" },
    }],
  },
};
