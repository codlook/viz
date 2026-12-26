// Site translation check: collects every Turkish source string of the site pages (elements
// marked `data-i18n` and `t("…")` calls in page scripts) and compares them with the dictionaries
// in docs/i18n/<code>.json. Usage:
//
//   deno task i18n            report missing, empty and unused entries per language (exit 1 on any)
//   deno task i18n --write    add the missing sources to every dictionary (empty values to fill
//                             in) and drop the unused ones; a new language in LANGUAGES gets its
//                             file created
//
// Keys are the source strings themselves (gettext style): the markup stays Turkish and the JSON
// files map Turkish → translation, so adding a language never touches a page.

import { LANGUAGES, SOURCE_LANG } from "../docs/assets/i18n.js";

const ROOT = new URL("../", import.meta.url);
/** Page files scanned, relative to the repository root (globs: `*` one segment, `**` any). */
export const PAGE_GLOBS = [
  "index.html",
  "examples/*.html",
  "examples/assets/*.js",
  "benchmarks/*.html",
  "tests/index.html",
  "docs/assets/*.js",
  "docs/assets/brand/index.html",
];
/** Files whose `t(` occurrences are documentation, not calls. */
const SKIP = new Set(["docs/assets/i18n.js"]);

const ENTITIES = /** @type {Record<string, string>} */ ({
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
});

/** Decodes the HTML entities a page attribute or text may carry. @param {string} s */
export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      return String.fromCodePoint(
        e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)),
      );
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Whitespace as the browser reports textContent of inline markup: collapsed and trimmed. */
export const norm = (/** @type {string} */ s) => s.replace(/\s+/g, " ").trim();

/**
 * Reads a JavaScript string expression at `i`: a literal ('…', "…" or `…`) or several joined with
 * `+`. Template expressions become `{0}`, `{1}` … in reading order. Returns null when `i` does not
 * start a string literal.
 * @param {string} src
 * @param {number} i
 * @returns {{ text: string, exprs: string[], end: number }|null}
 */
export function readStringExpr(src, i) {
  let text = "";
  /** @type {string[]} */
  const exprs = [];
  let pos = i;
  for (;;) {
    pos = skipSpace(src, pos);
    const q = src[pos];
    if (q !== '"' && q !== "'" && q !== "`") return null; // not a literal (or "a" + variable)
    pos++;
    for (;;) {
      if (pos >= src.length) return null;
      const c = src[pos];
      if (c === "\\") {
        const [ch, next] = unescape(src, pos);
        text += ch;
        pos = next;
        continue;
      }
      if (c === q) {
        pos++;
        break;
      }
      if (q === "`" && c === "$" && src[pos + 1] === "{") {
        const close = matchBrace(src, pos + 1);
        const expr = src.slice(pos + 2, close).trim();
        let k = exprs.indexOf(expr);
        if (k < 0) k = exprs.push(expr) - 1;
        text += `{${k}}`;
        pos = close + 1;
        continue;
      }
      text += c;
      pos++;
    }
    const after = skipSpace(src, pos);
    if (src[after] === "+") {
      pos = after + 1;
      continue;
    }
    return { text, exprs, end: pos };
  }
}

/** @param {string} src @param {number} i */
function skipSpace(src, i) {
  while (i < src.length && /\s/.test(src[i])) i++;
  return i;
}

/**
 * Decodes the escape at `pos` (a backslash). @param {string} src @param {number} pos
 * @returns {[string, number]} the character and the position after the escape
 */
function unescape(src, pos) {
  const c = src[pos + 1];
  const simple = /** @type {Record<string, string>} */ ({
    n: "\n",
    t: "\t",
    r: "\r",
    b: "\b",
    f: "\f",
    v: "\v",
    "0": "\0",
    "\n": "",
  });
  if (c === "u") {
    if (src[pos + 2] === "{") {
      const end = src.indexOf("}", pos);
      return [String.fromCodePoint(parseInt(src.slice(pos + 3, end), 16)), end + 1];
    }
    return [String.fromCharCode(parseInt(src.slice(pos + 2, pos + 6), 16)), pos + 6];
  }
  if (c === "x") return [String.fromCharCode(parseInt(src.slice(pos + 2, pos + 4), 16)), pos + 4];
  if (c in simple) return [simple[c], pos + 2];
  return [c, pos + 2];
}

/**
 * Index of the `}` closing the `{` at `open`, skipping nested braces and strings.
 * @param {string} src @param {number} open
 */
function matchBrace(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "{") depth++;
    else if (c === "}") {
      if (--depth === 0) return i;
    } else if (c === '"' || c === "'" || c === "`") {
      const lit = readStringExpr(src, i);
      if (lit) i = lit.end - 1;
    }
  }
  throw new Error("i18n: unbalanced ${…} in template literal");
}

/** @typedef {{ source: string, where: string, kind: "text"|"html"|"attr"|"call" }} Found */

/** @param {string} src @param {number} index */
const lineOf = (src, index) => src.slice(0, index).split("\n").length;

/**
 * Source strings of the elements marked `data-i18n` in an HTML document.
 * @param {string} src
 * @param {string} file
 * @returns {Found[]}
 */
export function extractMarkup(src, file) {
  /** @type {Found[]} */
  const out = [];
  const tagRe = /<([a-zA-Z][\w-]*)\b([^>]*?)\sdata-i18n(?:="([^"]*)")?([^>]*)>/g;
  let m;
  while ((m = tagRe.exec(src))) {
    const [whole, tag, before, value = "", after] = m;
    const attrs = `${before} ${after}`;
    const where = `${file}:${lineOf(src, m.index)}`;
    const what = value.split(/\s+/).filter(Boolean);
    if (!what.length) what.push("text");
    for (const w of what) {
      if (w === "text" || w === "html") {
        if (whole.endsWith("/>")) throw new Error(`${where}: data-i18n text on a void <${tag}>`);
        const inner = innerOf(src, tag, m.index + whole.length, where);
        if (w === "text" && /<[a-zA-Z]/.test(inner)) {
          throw new Error(`${where}: <${tag} data-i18n> has child elements; use data-i18n="html"`);
        }
        // The key of an html element is its text, as the browser's textContent gives it.
        out.push({ source: norm(decodeEntities(inner.replace(/<[^>]+>/g, ""))), where, kind: w });
        continue;
      }
      const attr = new RegExp(`\\s${w}="([^"]*)"`).exec(attrs);
      if (!attr) throw new Error(`${where}: data-i18n="${w}" but <${tag}> has no ${w} attribute`);
      out.push({ source: decodeEntities(attr[1]), where, kind: "attr" });
    }
  }
  return out;
}

/**
 * Markup between an opening tag (ending at `start`) and its closing tag.
 * @param {string} src @param {string} tag @param {number} start @param {string} where
 */
function innerOf(src, tag, start, where) {
  const re = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, "g");
  re.lastIndex = start;
  let depth = 1;
  let m;
  while ((m = re.exec(src))) {
    if (m[0].startsWith("</")) depth--;
    else if (!m[0].endsWith("/>")) depth++;
    if (depth === 0) return src.slice(start, m.index);
  }
  throw new Error(`${where}: <${tag}> is never closed`);
}

/**
 * Source strings of the `t("…")` and `translate(lang, "…")` calls in a script (or in the scripts
 * of an HTML page). Calls whose first argument is not a string literal are skipped: they pass a
 * source that is extracted elsewhere.
 * @param {string} src
 * @param {string} file
 * @returns {Found[]}
 */
export function extractCalls(src, file) {
  /** @type {Found[]} */
  const out = [];
  for (const callRe of [/(?<![\w$])t\s*\(/g, /(?<![\w$])translate\(\s*[\w.]+\s*,/g]) {
    let m;
    while ((m = callRe.exec(src))) {
      const lit = readStringExpr(src, m.index + m[0].length);
      if (!lit) continue;
      out.push({ source: lit.text, where: `${file}:${lineOf(src, m.index)}`, kind: "call" });
    }
  }
  return out;
}

/**
 * Files matched by PAGE_GLOBS, as root-relative paths with forward slashes.
 * @returns {Promise<string[]>}
 */
export async function pageFiles() {
  /** @type {string[]} */
  const files = [];
  for (const glob of PAGE_GLOBS) {
    const parts = glob.split("/");
    const name = /** @type {string} */ (parts.pop());
    const dir = parts.join("/");
    const re = new RegExp(`^${name.replace(/\./g, "\\.").replace(/\*/g, "[^/]*")}$`);
    for await (const e of Deno.readDir(new URL(`${dir ? `${dir}/` : ""}`, ROOT))) {
      if (e.isFile && re.test(e.name)) files.push(dir ? `${dir}/${e.name}` : e.name);
    }
  }
  return files.filter((f) => !SKIP.has(f)).sort();
}

/**
 * Every source string of the site with the places it is used.
 * @returns {Promise<Map<string, Found[]>>}
 */
export async function collectSources() {
  /** @type {Map<string, Found[]>} */
  const map = new Map();
  for (const file of await pageFiles()) {
    const src = await Deno.readTextFile(new URL(file, ROOT));
    const found = file.endsWith(".html")
      ? [...extractMarkup(src, file), ...extractCalls(src, file)]
      : extractCalls(src, file);
    for (const f of found) {
      if (!f.source) throw new Error(`${f.where}: empty translation source`);
      const list = map.get(f.source) ?? [];
      list.push(f);
      map.set(f.source, list);
    }
  }
  return map;
}

/** @param {string} lang */
export const dictionaryUrl = (lang) => new URL(`docs/i18n/${lang}.json`, ROOT);

/**
 * Reads a dictionary; a missing file is an empty one (so `--write` can create it).
 * @param {string} lang
 * @returns {Promise<Record<string, string>>}
 */
export async function readDictionary(lang) {
  try {
    return JSON.parse(await Deno.readTextFile(dictionaryUrl(lang)));
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return {};
    throw err;
  }
}

/**
 * Compares one dictionary with the sources.
 * @param {Record<string, string>} dict
 * @param {Map<string, Found[]>} sources
 */
export function compare(dict, sources) {
  const missing = [...sources.keys()].filter((s) => !(s in dict));
  const empty = Object.entries(dict).filter(([k, v]) => sources.has(k) && !v.trim()).map(([k]) =>
    k
  );
  const unused = Object.keys(dict).filter((k) => !sources.has(k));
  return { missing, empty, unused };
}

/** Languages that need a dictionary (every listed one but the source). */
export const translatedLanguages = () =>
  LANGUAGES.map((l) => l.code).filter((c) => c !== SOURCE_LANG);

/** @param {string[]} items @param {Map<string, Found[]>} sources */
function show(items, sources) {
  return items.map((s) =>
    `    ${JSON.stringify(s)}  (${sources.get(s)?.[0]?.where ?? "dictionary"})`
  )
    .join("\n");
}

if (import.meta.main) {
  const write = Deno.args.includes("--write");
  const sources = await collectSources();
  let problems = 0;
  console.log(`${sources.size} source strings in ${(await pageFiles()).length} files`);
  for (const lang of translatedLanguages()) {
    const dict = await readDictionary(lang);
    const { missing, empty, unused } = compare(dict, sources);
    console.log(
      `${lang}: ${
        Object.keys(dict).length
      } entries, ${missing.length} missing, ${empty.length} empty, ${unused.length} unused`,
    );
    if (missing.length) console.log("  missing:\n" + show(missing, sources));
    if (empty.length) console.log("  empty:\n" + show(empty, sources));
    if (unused.length) console.log("  unused:\n" + show(unused, sources));
    problems += missing.length + empty.length + unused.length;
    if (write) {
      /** @type {Record<string, string>} */
      const next = {};
      for (const s of [...sources.keys()].sort((a, b) => a.localeCompare(b, "tr"))) {
        next[s] = dict[s] ?? "";
      }
      await Deno.writeTextFile(dictionaryUrl(lang), JSON.stringify(next, null, 2) + "\n");
      console.log(`  wrote docs/i18n/${lang}.json (${Object.keys(next).length} entries)`);
    }
  }
  if (problems && !write) Deno.exit(1);
}
