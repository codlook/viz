// Page manifest of the developer portal. Sources are relative to docs/index.html; the root
// markdown files (architecture, changelog, roadmap, contributing) are loaded directly so the
// portal and the repository never drift apart.

import { LANGUAGES, SOURCE_LANG, translate } from "./i18n.js";

/** @typedef {{ id: string, title: string, source: string, group: string, kind?: "page"|"playground" }} Page */

/** Portal languages: Turkish sources are `guides/<id>.md`, the others `guides/<id>.<code>.md`. */
export const LANGS = LANGUAGES.map((l) => l.code);
/** @typedef {string} Lang */

/** Marks a Turkish source for the i18n check; the portal translates titles when it shows them. */
const t = (/** @type {string} */ source) => source;

/** @type {{ id: string, title: string, pages: { id: string, title: string, source?: string, kind?: "page"|"playground" }[] }[]} */
export const GROUPS = [
  {
    id: "start",
    title: t("Başlarken"),
    pages: [
      { id: "introduction", title: t("Giriş") },
      { id: "installation", title: t("Kurulum") },
      { id: "quick-start", title: t("Hızlı Başlangıç") },
      {
        id: "playground",
        title: t("Playground"),
        kind: "playground",
        source: "guides/playground.md",
      },
    ],
  },
  {
    id: "foundations",
    title: t("Temeller"),
    pages: [
      { id: "architecture", title: t("Mimari"), source: "../ARCHITECTURE.md" },
      { id: "core-engine", title: t("Core Engine") },
      { id: "json-configuration", title: t("JSON Yapılandırması") },
    ],
  },
  {
    id: "engines",
    title: t("Motorlar"),
    pages: [
      { id: "chart-engine", title: t("Chart Engine") },
      { id: "datagrid", title: t("DataGrid") },
      { id: "map-engine", title: t("Map Engine") },
      { id: "financial-engine", title: t("Financial Engine") },
      { id: "report-engine", title: t("Report Engine") },
      { id: "dashboard", title: t("Dashboard") },
      { id: "barcode", title: t("Barkod ve QR") },
    ],
  },
  {
    id: "data",
    title: t("Veri"),
    pages: [
      { id: "rest-api", title: t("REST API") },
      { id: "graphql", title: t("GraphQL") },
      { id: "data-sources", title: t("Veri Kaynakları") },
    ],
  },
  {
    id: "output",
    title: t("Çıktı ve Görünüm"),
    pages: [
      { id: "export-engine", title: t("Export Engine") },
      { id: "theme-engine", title: t("Theme Engine") },
      { id: "designer", title: t("Designer") },
    ],
  },
  {
    id: "guides",
    title: t("Rehberler"),
    pages: [
      { id: "security", title: t("Güvenlik") },
      { id: "performance", title: t("Performans") },
      { id: "testing", title: t("Test") },
      { id: "plugins", title: t("Eklentiler") },
      { id: "frameworks", title: t("Framework Entegrasyonu") },
    ],
  },
  {
    id: "reference",
    title: t("Referans"),
    pages: [
      { id: "api-reference", title: t("API Referansı") },
      { id: "examples", title: t("Örnekler") },
    ],
  },
  {
    id: "more",
    title: t("Diğer"),
    pages: [
      { id: "migration-guide", title: t("Geçiş Rehberi") },
      { id: "faq", title: t("SSS") },
      { id: "troubleshooting", title: t("Sorun Giderme") },
      {
        id: "release-notes",
        title: t("Sürüm Notları"),
        source: "../RELEASE-NOTES.md",
      },
      { id: "changelog", title: t("Changelog"), source: "../CHANGELOG.md" },
      { id: "roadmap", title: t("Yol Haritası"), source: "../ROADMAP.md" },
      { id: "contributing", title: t("Katkı"), source: "../CONTRIBUTING.md" },
    ],
  },
];

/** @type {Page[]} */
export const PAGES = GROUPS.flatMap((g) =>
  g.pages.map((p) => ({
    id: p.id,
    title: p.title,
    group: g.title,
    source: p.source ?? `guides/${p.id}.md`,
    kind: p.kind ?? "page",
  }))
);

export const HOME_PAGE = "introduction";

/**
 * Page title in the given language.
 * @param {Page} page @param {Lang} lang
 */
export function pageTitle(page, lang) {
  return translate(lang, page.title);
}

/**
 * Source path of a page in the given language: guide pages have one per language
 * (`guides/<id>.<code>.md`, the Turkish one without a code); root markdown files (changelog,
 * roadmap, …) have one version.
 * @param {Page} page @param {Lang} lang
 */
export function sourceFor(page, lang) {
  if (lang !== SOURCE_LANG && page.source.startsWith("guides/")) {
    return page.source.replace(/\.md$/, `.${lang}.md`);
  }
  return page.source;
}

/**
 * Sources to try for a page in the given language, best first: its own, then the English one,
 * then the Turkish original. The portal shows the first that exists, with a notice when it is
 * not the first candidate.
 * @param {Page} page @param {Lang} lang
 */
export function sourcesFor(page, lang) {
  return [...new Set([sourceFor(page, lang), sourceFor(page, "en"), page.source])];
}

/**
 * Whether a page can have its own source in the language (false → the portal shows the Turkish
 * one with a notice).
 * @param {Page} page @param {Lang} lang
 */
export function hasLanguage(page, lang) {
  return lang === SOURCE_LANG || page.source.startsWith("guides/");
}

/** @param {string} id */
export function pageById(id) {
  return PAGES.find((p) => p.id === id);
}

/**
 * Previous/next pages in reading order.
 * @param {string} id
 */
export function neighbours(id) {
  const i = PAGES.findIndex((p) => p.id === id);
  return {
    prev: i > 0 ? PAGES[i - 1] : undefined,
    next: i >= 0 && i < PAGES.length - 1 ? PAGES[i + 1] : undefined,
  };
}

/**
 * Maps a repository-relative markdown path (as linked from root files) to a page id.
 * @param {string} path e.g. "ROADMAP.md"
 */
export function pageForSource(path) {
  const name = path.split("/").pop()?.split("#")[0] ?? "";
  return PAGES.find((p) => p.source.split("/").pop() === name && p.source.startsWith(".."));
}
