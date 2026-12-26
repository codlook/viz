// Page manifest of the developer portal. Sources are relative to docs/index.html; the root
// markdown files (architecture, changelog, roadmap, contributing) are loaded directly so the
// portal and the repository never drift apart.

/** @typedef {{ id: string, title: string, en: string, source: string, group: string, groupEn: string, kind?: "page"|"playground" }} Page */

/** Portal languages: Turkish sources are `guides/<id>.md`, English ones `guides/<id>.en.md`. */
export const LANGS = /** @type {const} */ (["tr", "en"]);
/** @typedef {typeof LANGS[number]} Lang */

/** @type {{ id: string, title: string, en: string, pages: { id: string, title: string, en: string, source?: string, kind?: "page"|"playground" }[] }[]} */
export const GROUPS = [
  {
    id: "start",
    title: "Başlarken",
    en: "Getting started",
    pages: [
      { id: "introduction", title: "Giriş", en: "Introduction" },
      { id: "installation", title: "Kurulum", en: "Installation" },
      { id: "quick-start", title: "Hızlı Başlangıç", en: "Quick start" },
      {
        id: "playground",
        title: "Playground",
        en: "Playground",
        kind: "playground",
        source: "guides/playground.md",
      },
    ],
  },
  {
    id: "foundations",
    title: "Temeller",
    en: "Foundations",
    pages: [
      { id: "architecture", title: "Mimari", en: "Architecture", source: "../ARCHITECTURE.md" },
      { id: "core-engine", title: "Core Engine", en: "Core engine" },
      { id: "json-configuration", title: "JSON Yapılandırması", en: "JSON configuration" },
    ],
  },
  {
    id: "engines",
    title: "Motorlar",
    en: "Engines",
    pages: [
      { id: "chart-engine", title: "Chart Engine", en: "Chart engine" },
      { id: "datagrid", title: "DataGrid", en: "DataGrid" },
      { id: "map-engine", title: "Map Engine", en: "Map engine" },
      { id: "financial-engine", title: "Financial Engine", en: "Financial engine" },
      { id: "report-engine", title: "Report Engine", en: "Report engine" },
      { id: "dashboard", title: "Dashboard", en: "Dashboard" },
      { id: "barcode", title: "Barkod ve QR", en: "Barcode and QR" },
    ],
  },
  {
    id: "data",
    title: "Veri",
    en: "Data",
    pages: [
      { id: "rest-api", title: "REST API", en: "REST API" },
      { id: "graphql", title: "GraphQL", en: "GraphQL" },
      { id: "data-sources", title: "Veri Kaynakları", en: "Data sources" },
    ],
  },
  {
    id: "output",
    title: "Çıktı ve Görünüm",
    en: "Output & appearance",
    pages: [
      { id: "export-engine", title: "Export Engine", en: "Export engine" },
      { id: "theme-engine", title: "Theme Engine", en: "Theme engine" },
      { id: "designer", title: "Designer", en: "Designer" },
    ],
  },
  {
    id: "guides",
    title: "Rehberler",
    en: "Guides",
    pages: [
      { id: "security", title: "Güvenlik", en: "Security" },
      { id: "performance", title: "Performans", en: "Performance" },
      { id: "testing", title: "Test", en: "Testing" },
      { id: "plugins", title: "Eklentiler", en: "Plugins" },
      { id: "frameworks", title: "Framework Entegrasyonu", en: "Frameworks" },
    ],
  },
  {
    id: "reference",
    title: "Referans",
    en: "Reference",
    pages: [
      { id: "api-reference", title: "API Referansı", en: "API reference" },
      { id: "examples", title: "Örnekler", en: "Examples" },
    ],
  },
  {
    id: "more",
    title: "Diğer",
    en: "More",
    pages: [
      { id: "migration-guide", title: "Geçiş Rehberi", en: "Migration guide" },
      { id: "faq", title: "SSS", en: "FAQ" },
      { id: "troubleshooting", title: "Sorun Giderme", en: "Troubleshooting" },
      {
        id: "release-notes",
        title: "Sürüm Notları",
        en: "Release notes",
        source: "../RELEASE-NOTES.md",
      },
      { id: "changelog", title: "Changelog", en: "Changelog", source: "../CHANGELOG.md" },
      { id: "roadmap", title: "Yol Haritası", en: "Roadmap", source: "../ROADMAP.md" },
      { id: "contributing", title: "Katkı", en: "Contributing", source: "../CONTRIBUTING.md" },
    ],
  },
];

/** @type {Page[]} */
export const PAGES = GROUPS.flatMap((g) =>
  g.pages.map((p) => ({
    id: p.id,
    title: p.title,
    en: p.en,
    group: g.title,
    groupEn: g.en,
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
  return lang === "en" ? page.en : page.title;
}

/**
 * Source path for a page in the given language. Only guide pages have English sources
 * (`guides/<id>.en.md`); root markdown files (changelog, roadmap, …) have one version.
 * @param {Page} page @param {Lang} lang
 */
export function sourceFor(page, lang) {
  if (lang === "en" && page.source.startsWith("guides/")) {
    return page.source.replace(/\.md$/, ".en.md");
  }
  return page.source;
}

/**
 * Whether a page has its own source in the language (false → the portal shows the Turkish one
 * with a notice).
 * @param {Page} page @param {Lang} lang
 */
export function hasLanguage(page, lang) {
  return lang === "tr" || page.source.startsWith("guides/");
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
