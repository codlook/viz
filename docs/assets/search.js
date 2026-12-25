// Client-side full-text search over the markdown pages: sections keyed by heading, Turkish-aware
// tokens, prefix matching, title/heading boosts. Pure functions, tested under Deno.
import { blocksText, inlineText, parseMarkdown } from "./markdown.js";

/** @typedef {{ page: string, title: string, group: string, heading: string, anchor: string, text: string, tokens: Map<string, number> }} Section */
/** @typedef {{ sections: Section[] }} SearchIndex */

const STOP = new Set([
  "ve",
  "ile",
  "bir",
  "bu",
  "için",
  "the",
  "a",
  "of",
  "to",
  "in",
  "is",
  "da",
  "de",
  "mi",
  "mı",
]);

/**
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text) {
  return text
    .toLocaleLowerCase("tr")
    .replace(/[^\p{L}\p{N}_.-]+/gu, " ")
    .split(/\s+/)
    .flatMap((t) => t.split(/[.-]/).concat(t.includes(".") || t.includes("-") ? [t] : []))
    .map((t) => t.replace(/^[._-]+|[._-]+$/g, ""))
    .filter((t) => t.length > 1 && !STOP.has(t));
}

/**
 * @param {{ id: string, title: string, group: string, markdown: string }[]} pages
 * @returns {SearchIndex}
 */
export function buildIndex(pages) {
  /** @type {Section[]} */
  const sections = [];
  for (const page of pages) {
    const { blocks } = parseMarkdown(page.markdown);
    let heading = page.title;
    let anchor = "";
    /** @type {import("./markdown.js").Block[]} */
    let buf = [];
    const flush = () => {
      const text = blocksText(buf).slice(0, 4000);
      if (text.trim() || !sections.some((s) => s.page === page.id)) {
        sections.push({
          page: page.id,
          title: page.title,
          group: page.group,
          heading,
          anchor,
          text,
          tokens: count(tokenize(`${heading} ${text}`)),
        });
      }
      buf = [];
    };
    for (const b of blocks) {
      if (b.type === "heading" && b.level <= 3) {
        if (buf.length || sections.some((s) => s.page === page.id)) flush();
        if (b.level === 1) {
          heading = page.title;
          anchor = "";
        } else {
          heading = inlineText(b.children);
          anchor = b.id;
        }
      } else buf.push(b);
    }
    flush();
  }
  return { sections };
}

/** @param {string[]} tokens */
function count(tokens) {
  /** @type {Map<string, number>} */
  const m = new Map();
  for (const t of tokens) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

/**
 * @param {SearchIndex} index
 * @param {string} query
 * @param {number} [limit]
 * @returns {{ page: string, title: string, group: string, heading: string, anchor: string, score: number, snippet: string }[]}
 */
export function search(index, query, limit = 10) {
  const terms = tokenize(query);
  if (!terms.length) return [];
  const lowered = query.toLocaleLowerCase("tr").trim();
  const scored = [];
  for (const s of index.sections) {
    let score = 0;
    let matched = 0;
    for (const term of terms) {
      let hit = 0;
      for (const [tok, n] of s.tokens) {
        if (tok === term) hit += 3 * n;
        else if (tok.startsWith(term)) hit += 1.5 * n;
      }
      if (hit) matched++;
      score += Math.min(hit, 12);
    }
    if (matched < terms.length) continue;
    const title = s.title.toLocaleLowerCase("tr");
    const heading = s.heading.toLocaleLowerCase("tr");
    if (title.includes(lowered)) score += 20;
    if (heading.includes(lowered)) score += 12;
    if (!s.anchor) score += 2;
    scored.push({
      page: s.page,
      title: s.title,
      group: s.group,
      heading: s.heading,
      anchor: s.anchor,
      score,
      snippet: snippet(s.text, terms),
    });
  }
  scored.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "tr"));
  return scored.slice(0, limit);
}

/**
 * @param {string} text
 * @param {string[]} terms
 */
function snippet(text, terms) {
  const low = text.toLocaleLowerCase("tr");
  let at = -1;
  for (const t of terms) {
    const i = low.indexOf(t);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  const start = Math.max(0, at - 60);
  const piece = text.slice(start, start + 160).replace(/\s+/g, " ").trim();
  return (start > 0 ? "…" : "") + piece + (start + 160 < text.length ? "…" : "");
}
