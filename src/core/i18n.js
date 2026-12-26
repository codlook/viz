// UI strings of the library in the visitor's language. Each module keeps its own dictionary
// (`messages.js`: the same keys under a language code, "tr" and "en" shipped) and registers it
// with `defineMessages`, so a host can add a language at runtime with `addLanguage`. Components
// resolve a key through the render context's locale: the first registered language whose code
// prefixes the locale wins, otherwise English. Turkish is the source language and the last
// fallback, so a missing translation never renders as an empty label.

/** @typedef {Record<string, string>} Messages */
/** @typedef {{ tr: Messages, en: Messages } & Record<string, Messages>} Dictionary */
/** @typedef {Record<string, string|number>|(string|number)[]} Params */

/** Source language of every dictionary; also the last fallback. */
export const SOURCE_LANG = "tr";
/** Language shown to visitors whose locale matches no registered language. */
export const FALLBACK_LANG = "en";

/** @type {Map<string, Dictionary>} */
const registry = new Map();
/** Languages added before their module loaded (modules are lazy); merged on registration. */
/** @type {Map<string, Record<string, Messages>>} */
const pending = new Map();

/**
 * Registers a module dictionary under `name` ("charts", "designer", …) and returns it, so a host
 * can later extend it with `addLanguage`.
 * @param {string} name
 * @param {Dictionary} dict
 * @returns {Dictionary}
 */
export function defineMessages(name, dict) {
  registry.set(name, dict);
  for (const [code, messages] of Object.entries(pending.get(name) ?? {})) {
    dict[code] = { ...(dict[code] ?? {}), ...messages };
  }
  pending.delete(name);
  return dict;
}

/**
 * Adds (or completes) a language for the registered dictionaries:
 * `addLanguage("de", { charts: { noData: "Keine Daten" }, datagrid: { … } })`.
 * Keys that stay untranslated fall back to English, then Turkish. Modules load lazily, so a
 * language given for a module that is not loaded yet is kept and merged when it registers;
 * `messageModules()` lists the names in use.
 * @param {string} lang Language code ("de"; "pt-BR" is stored as "pt" and matches "pt-*" locales).
 * @param {Record<string, Messages>} perModule
 */
export function addLanguage(lang, perModule) {
  const code = normalizeLang(lang);
  for (const [name, messages] of Object.entries(perModule)) {
    const dict = registry.get(name);
    if (dict) {
      dict[code] = { ...(dict[code] ?? {}), ...messages };
      continue;
    }
    const later = pending.get(name) ?? {};
    later[code] = { ...(later[code] ?? {}), ...messages };
    pending.set(name, later);
  }
}

/** Names of the registered dictionaries, in registration order. */
export function messageModules() {
  return [...registry.keys()];
}

/** Language codes present in every registered dictionary (the ones a visitor can fully get). */
export function languages() {
  const dicts = [...registry.values()];
  if (!dicts.length) return [SOURCE_LANG, FALLBACK_LANG];
  const first = Object.keys(dicts[0]);
  return first.filter((code) => dicts.every((d) => code in d));
}

/** @param {string} lang */
function normalizeLang(lang) {
  return String(lang).trim().toLowerCase().split(/[-_]/)[0];
}

/**
 * Language of a BCP 47 locale for UI strings: the first code in `langs` that is the locale or
 * prefixes it ("de-AT" → "de"), else English when offered, else the first code.
 * @param {string|undefined|null} locale
 * @param {readonly string[]} [langs] Candidate codes (default: the registered languages).
 * @returns {string}
 */
export function uiLang(locale, langs = languages()) {
  const l = String(locale ?? "").toLowerCase();
  for (const code of langs) {
    if (l === code || l.startsWith(`${code}-`) || l.startsWith(`${code}_`)) return code;
  }
  return langs.includes(FALLBACK_LANG) ? FALLBACK_LANG : (langs[0] ?? SOURCE_LANG);
}

/**
 * Fills `{name}` (object params) or `{0}` (array params) placeholders; unknown ones stay visible.
 * @param {string} text
 * @param {Params} [params]
 */
export function interpolate(text, params) {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, k) => {
    const v = Array.isArray(params) ? params[Number(k)] : params[k];
    return v === undefined ? m : String(v);
  });
}

/**
 * Resolves `key` in `dict` for `locale`, filling placeholders from `params`.
 * Unknown keys return the key itself so a typo is visible, never silent.
 * @param {Dictionary} dict
 * @param {string|undefined|null} locale
 * @param {string} key
 * @param {Params} [params]
 */
export function translate(dict, locale, key, params) {
  const lang = uiLang(locale, Object.keys(dict));
  const text = dict[lang]?.[key] ?? dict[FALLBACK_LANG]?.[key] ?? dict[SOURCE_LANG]?.[key] ?? key;
  return interpolate(text, params);
}

/**
 * A translator bound to one dictionary and locale: `const t = translator(MESSAGES, ctx.locale)`.
 * @param {Dictionary} dict
 * @param {string|undefined|null} locale
 * @returns {(key: string, params?: Params) => string}
 */
export function translator(dict, locale) {
  return (key, params) => translate(dict, locale, key, params);
}

/**
 * Keys missing per language: for every language other than the source, the source keys it
 * lacks; under the source code, keys another language has that the source lacks. Tests assert
 * every list is empty for every module.
 * @param {Dictionary} dict
 * @returns {Record<string, string[]>}
 */
export function missingKeys(dict) {
  const source = Object.keys(dict[SOURCE_LANG] ?? {});
  /** @type {Record<string, string[]>} */
  const out = {};
  const extra = new Set();
  for (const [code, messages] of Object.entries(dict)) {
    if (code === SOURCE_LANG) continue;
    out[code] = source.filter((k) => !(k in messages));
    for (const k of Object.keys(messages)) if (!(k in dict[SOURCE_LANG])) extra.add(k);
  }
  out[SOURCE_LANG] = [...extra];
  return out;
}
