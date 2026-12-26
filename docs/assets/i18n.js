// Site language for every page outside the library. Turkish is the source: pages keep Turkish
// text in the markup and in `t("…")` calls; the other languages live in `docs/i18n/<code>.json`
// as source → translation maps (gettext style, no invented keys). Adding a language means a new
// JSON file and a line in LANGUAGES. Visitors get the first of their browser languages that the
// site offers, English when none matches; `?lang=` and the remembered choice win over that.

import { interpolate } from "../../src/core/i18n.js";

export const LANG_KEY = "codlook-viz:lang";
/** Language of the markup and of the `t()` sources; needs no dictionary. */
export const SOURCE_LANG = "tr";
/** Shown when no browser language matches; also the fallback for an untranslated string. */
export const FALLBACK_LANG = "en";

/**
 * Languages the site offers. `name` is the language's own name (what a speaker looks for in a
 * menu); `locale` is the BCP 47 tag the library formats numbers and dates with.
 * @type {readonly { code: string, name: string, locale: string }[]}
 */
export const LANGUAGES = Object.freeze([
  { code: "tr", name: "Türkçe", locale: "tr-TR" },
  { code: "en", name: "English", locale: "en-US" },
]);

const CODES = LANGUAGES.map((l) => l.code);
/** @type {Map<string, Record<string, string>>} */
const loaded = new Map([[SOURCE_LANG, {}]]);
/** @type {Map<string, Promise<Record<string, string>>>} */
const loading = new Map();

/** @param {unknown} v @returns {v is string} */
export const isLang = (v) => typeof v === "string" && CODES.includes(v);

/**
 * The site language for a list of preferred locales ("de-AT", "tr", …): the first preference
 * the site offers, matched by language prefix; English otherwise.
 * @param {readonly string[]} prefs
 */
export function matchLang(prefs) {
  for (const p of prefs) {
    const code = String(p).toLowerCase().split(/[-_]/)[0];
    if (CODES.includes(code)) return code;
  }
  return FALLBACK_LANG;
}

/**
 * ?lang= beats the remembered choice, which beats the browser's languages.
 * @returns {string}
 */
export function detectLang() {
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (isLang(q)) return q;
    const stored = localStorage.getItem(LANG_KEY);
    if (isLang(stored)) return stored;
  } catch {
    // no location/storage (sandboxed frame, private mode)
  }
  const prefs = typeof navigator === "undefined"
    ? []
    : (navigator.languages?.length ? navigator.languages : [navigator.language ?? ""]);
  return matchLang(prefs);
}

/** @param {string} lang */
export function rememberLang(lang) {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
}

/**
 * BCP 47 locale for number/date formatting in the library (`render(el, spec, { locale })`).
 * @param {string} lang
 */
export function localeFor(lang) {
  return (LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0]).locale;
}

/**
 * The language's own name, for menus.
 * @param {string} lang
 */
export function languageName(lang) {
  return LANGUAGES.find((l) => l.code === lang)?.name ?? lang;
}

/**
 * Switches the page to `lang`: remembers it and reloads so every component re-renders in the
 * new language (an explicit ?lang= in the address is replaced rather than left to win again).
 * @param {string} lang
 */
export function switchLang(lang) {
  rememberLang(lang);
  const url = new URL(location.href);
  if (url.searchParams.has("lang")) {
    url.searchParams.set("lang", lang);
    location.assign(url.href);
  } else location.reload();
}

/**
 * Loads the dictionary of `lang` (and the English one it falls back to) from `docs/i18n/`.
 * The source language needs none. Loaded once; later calls return the cached map. A missing
 * file is an error: a listed language must ship its dictionary.
 * @param {string} lang
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<Record<string, string>>}
 */
export function loadMessages(lang, fetchFn = fetch) {
  const done = loaded.get(lang);
  if (done) return Promise.resolve(done);
  let job = loading.get(lang);
  if (!job) {
    job = (async () => {
      if (lang !== FALLBACK_LANG) await loadMessages(FALLBACK_LANG, fetchFn);
      const url = new URL(`../i18n/${lang}.json`, import.meta.url);
      const res = await fetchFn(url.href);
      if (!res.ok) throw new Error(`i18n: ${url.pathname} → HTTP ${res.status}`);
      /** @type {Record<string, string>} */
      const messages = await res.json();
      loaded.set(lang, messages);
      return messages;
    })();
    loading.set(lang, job);
  }
  return job;
}

/**
 * Registers a dictionary without fetching (tests, pre-bundled pages).
 * @param {string} lang
 * @param {Record<string, string>} messages
 */
export function setMessages(lang, messages) {
  loaded.set(lang, messages);
}

/**
 * Translates a Turkish source string into `lang`: the language's entry, else the English one,
 * else the source itself. Placeholders are `{0}` with an array or `{name}` with an object.
 * @param {string} lang
 * @param {string} source
 * @param {import("../../src/core/i18n.js").Params} [params]
 */
export function translate(lang, source, params) {
  const text = lang === SOURCE_LANG
    ? source
    : (loaded.get(lang)?.[source] || loaded.get(FALLBACK_LANG)?.[source] || source);
  return interpolate(text, params);
}

/**
 * A translator bound to one language: `const t = translator(lang); t("Toplam {0} kayıt", [n])`.
 * Call `loadMessages(lang)` first (or `initLang()`), otherwise the sources come back untranslated.
 * @param {string} lang
 * @returns {(source: string, params?: import("../../src/core/i18n.js").Params) => string}
 */
export function translator(lang) {
  return (source, params) => translate(lang, source, params);
}

/** Collapses the whitespace of markup text so the key matches the JSON entry. */
const norm = (/** @type {string|null} */ s) => (s ?? "").replace(/\s+/g, " ").trim();
/** Sources of the elements already applied, so a second apply does not translate a translation. */
/** @type {WeakMap<Element, Record<string, string>>} */
const sources = new WeakMap();

/**
 * Applies `lang` to static markup: sets <html lang>, then translates every element marked
 * `data-i18n`. The marker's value says what to translate: empty for the text, otherwise a
 * space-separated list such as "title" or "text placeholder"; `html` replaces the inner HTML
 * (the translation carries the inline tags; the key is the element's text). Turkish is the
 * markup itself.
 * @param {string} lang
 * @param {Document|HTMLElement} [root]
 */
export function applyLang(lang, root = document) {
  if (root instanceof Document) root.documentElement.lang = lang;
  const t = translator(lang);
  for (const el of root.querySelectorAll("[data-i18n]")) {
    const parts = (el.getAttribute("data-i18n") ?? "").split(/\s+/).filter(Boolean);
    const what = parts.length ? parts : ["text"];
    let src = sources.get(el);
    if (!src) {
      src = {};
      for (const w of what) {
        src[w] = w === "text" || w === "html" ? norm(el.textContent) : (el.getAttribute(w) ?? "");
      }
      sources.set(el, src);
    }
    for (const w of what) {
      const value = t(src[w]);
      if (w === "text") el.textContent = value;
      else if (w === "html") el.innerHTML = value;
      else el.setAttribute(w, value);
    }
  }
}

/**
 * One call for a page: detects the language, loads its dictionary, applies it to the markup and
 * returns what the page needs for its scripts and `render()` calls.
 * @param {{ apply?: boolean, fetch?: typeof fetch }} [opts]
 * @returns {Promise<{ lang: string, locale: string, t: ReturnType<typeof translator> }>}
 */
export async function initLang(opts = {}) {
  const lang = detectLang();
  await loadMessages(lang, opts.fetch);
  if (opts.apply !== false) applyLang(lang);
  return { lang, locale: localeFor(lang), t: translator(lang) };
}
