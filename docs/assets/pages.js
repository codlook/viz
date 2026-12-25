// Page manifest of the developer portal. Sources are relative to docs/index.html; the root
// markdown files (architecture, changelog, roadmap, contributing) are loaded directly so the
// portal and the repository never drift apart.

/** @typedef {{ id: string, title: string, source: string, group: string, kind?: "page"|"playground" }} Page */

/** @type {{ id: string, title: string, pages: { id: string, title: string, source?: string, kind?: "page"|"playground" }[] }[]} */
export const GROUPS = [
  {
    id: "start",
    title: "Başlarken",
    pages: [
      { id: "introduction", title: "Giriş" },
      { id: "installation", title: "Kurulum" },
      { id: "quick-start", title: "Hızlı Başlangıç" },
      { id: "playground", title: "Playground", kind: "playground", source: "guides/playground.md" },
    ],
  },
  {
    id: "foundations",
    title: "Temeller",
    pages: [
      { id: "architecture", title: "Mimari", source: "../ARCHITECTURE.md" },
      { id: "core-engine", title: "Core Engine" },
      { id: "json-configuration", title: "JSON Yapılandırması" },
    ],
  },
  {
    id: "engines",
    title: "Motorlar",
    pages: [
      { id: "chart-engine", title: "Chart Engine" },
      { id: "datagrid", title: "DataGrid" },
      { id: "map-engine", title: "Map Engine" },
      { id: "financial-engine", title: "Financial Engine" },
      { id: "report-engine", title: "Report Engine" },
      { id: "dashboard", title: "Dashboard" },
    ],
  },
  {
    id: "data",
    title: "Veri",
    pages: [
      { id: "rest-api", title: "REST API" },
      { id: "graphql", title: "GraphQL" },
      { id: "data-sources", title: "Veri Kaynakları" },
    ],
  },
  {
    id: "output",
    title: "Çıktı ve Görünüm",
    pages: [
      { id: "export-engine", title: "Export Engine" },
      { id: "theme-engine", title: "Theme Engine" },
      { id: "designer", title: "Designer" },
    ],
  },
  {
    id: "guides",
    title: "Rehberler",
    pages: [
      { id: "security", title: "Güvenlik" },
      { id: "performance", title: "Performans" },
      { id: "testing", title: "Test" },
      { id: "plugins", title: "Eklentiler" },
    ],
  },
  {
    id: "reference",
    title: "Referans",
    pages: [
      { id: "api-reference", title: "API Referansı" },
      { id: "examples", title: "Örnekler" },
    ],
  },
  {
    id: "more",
    title: "Diğer",
    pages: [
      { id: "migration-guide", title: "Geçiş Rehberi" },
      { id: "faq", title: "SSS" },
      { id: "troubleshooting", title: "Sorun Giderme" },
      { id: "release-notes", title: "Sürüm Notları", source: "../RELEASE-NOTES.md" },
      { id: "changelog", title: "Changelog", source: "../CHANGELOG.md" },
      { id: "roadmap", title: "Yol Haritası", source: "../ROADMAP.md" },
      { id: "contributing", title: "Katkı", source: "../CONTRIBUTING.md" },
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
