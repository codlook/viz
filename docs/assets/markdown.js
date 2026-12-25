// Minimal CommonMark-style parser producing a plain AST (no DOM), so it runs and is tested under
// Deno. Raw HTML is never interpreted: it is kept as text and escaped by the renderer.

/**
 * @typedef {{ type: "text", text: string }
 *   | { type: "code", text: string }
 *   | { type: "strong", children: Inline[] }
 *   | { type: "em", children: Inline[] }
 *   | { type: "link", href: string, title?: string, children: Inline[] }
 *   | { type: "image", src: string, alt: string }
 *   | { type: "br" }} Inline
 */
/**
 * @typedef {{ type: "heading", level: number, text: string, id: string, children: Inline[] }
 *   | { type: "paragraph", children: Inline[] }
 *   | { type: "code", lang: string, meta: string, text: string }
 *   | { type: "list", ordered: boolean, start: number, items: ListItem[] }
 *   | { type: "table", header: Inline[][], aligns: (string|null)[], rows: Inline[][][] }
 *   | { type: "blockquote", children: Block[] }
 *   | { type: "hr" }} Block
 */
/** @typedef {{ children: Block[], checked?: boolean }} ListItem */

const FENCE = /^(`{3,}|~{3,})\s*([\w-]*)\s*(.*)$/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

/**
 * Turns heading text into a stable anchor id (Turkish-aware lowercase).
 * @param {string} text
 */
export function slugify(text) {
  return text
    .toLocaleLowerCase("tr")
    .replace(/[`*_]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "") || "bolum";
}

/**
 * Strips inline markup for plain-text uses (TOC labels, search).
 * @param {Inline[]} inlines
 * @returns {string}
 */
export function inlineText(inlines) {
  return inlines.map((n) => {
    switch (n.type) {
      case "text":
      case "code":
        return n.text;
      case "image":
        return n.alt;
      case "br":
        return " ";
      default:
        return inlineText(n.children);
    }
  }).join("");
}

/**
 * @param {string} text
 * @returns {{ blocks: Block[], headings: { level: number, text: string, id: string }[] }}
 */
export function parseMarkdown(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  /** @type {Set<string>} */
  const ids = new Set();
  /** @type {{ level: number, text: string, id: string }[]} */
  const headings = [];
  const blocks = parseBlocks(lines, ids, headings);
  return { blocks, headings };
}

/**
 * @param {string[]} lines
 * @param {Set<string>} ids
 * @param {{ level: number, text: string, id: string }[]} headings
 * @returns {Block[]}
 */
function parseBlocks(lines, ids, headings) {
  /** @type {Block[]} */
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = line.match(FENCE);
    if (fence) {
      const marker = fence[1];
      const body = [];
      i++;
      while (i < lines.length && !lines[i].startsWith(marker)) body.push(lines[i++]);
      i++; // closing fence (or EOF)
      blocks.push({ type: "code", lang: fence[2], meta: fence[3].trim(), text: body.join("\n") });
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      const children = parseInline(heading[2]);
      const plain = inlineText(children);
      let id = slugify(plain);
      for (let n = 2; ids.has(id); n++) id = `${slugify(plain)}-${n}`;
      ids.add(id);
      headings.push({ level: heading[1].length, text: plain, id });
      blocks.push({ type: "heading", level: heading[1].length, text: plain, id, children });
      i++;
      continue;
    }
    if (HR.test(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }
    if (line.trimStart().startsWith(">")) {
      const inner = [];
      while (i < lines.length && lines[i].trimStart().startsWith(">")) {
        inner.push(lines[i].trimStart().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", children: parseBlocks(inner, ids, headings) });
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const header = splitRow(line).map(parseInline);
      const aligns = splitRow(lines[i + 1]).map((c) => {
        const t = c.trim();
        if (t.startsWith(":") && t.endsWith(":")) return "center";
        if (t.endsWith(":")) return "right";
        if (t.startsWith(":")) return "left";
        return null;
      });
      i += 2;
      /** @type {Inline[][][]} */
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        rows.push(splitRow(lines[i]).map(parseInline));
        i++;
      }
      blocks.push({ type: "table", header, aligns, rows });
      continue;
    }
    const item = line.match(LIST_ITEM);
    if (item) {
      const collected = [];
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) {
          // A blank line ends the list unless the next non-blank line is still indented/list.
          const next = lines[i + 1];
          const nextItem = next?.match(LIST_ITEM);
          const sameList = nextItem && nextItem[1].length === item[1].length &&
            /\d/.test(nextItem[2]) === /\d/.test(item[2]);
          if (next !== undefined && (sameList || /^\s{2,}\S/.test(next))) {
            collected.push("");
            i++;
            continue;
          }
          break;
        }
        if (
          LIST_ITEM.test(l) || /^\s{2,}\S/.test(l) ||
          (collected.length && !HEADING.test(l) && !FENCE.test(l))
        ) {
          collected.push(l);
          i++;
          continue;
        }
        break;
      }
      blocks.push(parseList(collected, ids, headings));
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim()) {
      const l = lines[i];
      if (HEADING.test(l) || FENCE.test(l) || HR.test(l) || l.trimStart().startsWith(">")) break;
      if (para.length && LIST_ITEM.test(l)) break;
      para.push(l.trim());
      i++;
    }
    blocks.push({ type: "paragraph", children: parseInline(para.join("\n")) });
  }
  return blocks;
}

/**
 * Builds a (possibly nested) list from its raw lines.
 * @param {string[]} lines
 * @param {Set<string>} ids
 * @param {{ level: number, text: string, id: string }[]} headings
 * @returns {Block}
 */
function parseList(lines, ids, headings) {
  const first = /** @type {RegExpMatchArray} */ (lines[0].match(LIST_ITEM));
  const indent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const start = ordered ? parseInt(first[2], 10) : 1;
  /** @type {ListItem[]} */
  const items = [];
  /** @type {string[]|null} */
  let current = null;
  const flush = () => {
    if (!current) return;
    const head = current[0];
    const rest = current.slice(1).map((l) => l.slice(Math.min(indent + 2, leading(l))));
    let checked;
    let text = head;
    const task = head.match(/^\[([ xX])\]\s+(.*)$/);
    if (task) {
      checked = task[1] !== " ";
      text = task[2];
    }
    const children = parseBlocks([text, ...rest], ids, headings);
    items.push(checked === undefined ? { children } : { children, checked });
  };
  for (const l of lines) {
    const m = l.match(LIST_ITEM);
    if (m && m[1].length <= indent) {
      flush();
      current = [m[3]];
    } else if (current) {
      current.push(l);
    }
  }
  flush();
  return { type: "list", ordered, start, items };
}

/** @param {string} l */
function leading(l) {
  return l.length - l.trimStart().length;
}

/** @param {string} line */
function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  /** @type {string[]} */
  const cells = [];
  let cur = "";
  let inCode = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "`") inCode = !inCode;
    if (ch === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (ch === "|" && !inCode) {
      cells.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Inline parser: code spans, emphasis, links, images, autolinks, hard breaks, escapes.
 * @param {string} src
 * @returns {Inline[]}
 */
export function parseInline(src) {
  /** @type {Inline[]} */
  const out = [];
  let buf = "";
  const flush = () => {
    if (buf) out.push({ type: "text", text: buf });
    buf = "";
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "\\" && i + 1 < src.length && /[\\`*_{}[\]()#+\-.!|<>]/.test(src[i + 1])) {
      buf += src[i + 1];
      i += 2;
      continue;
    }
    if (ch === "`") {
      const run = src.slice(i).match(/^`+/)?.[0] ?? "`";
      const end = src.indexOf(run, i + run.length);
      if (end > 0) {
        flush();
        out.push({ type: "code", text: src.slice(i + run.length, end).trim() });
        i = end + run.length;
        continue;
      }
    }
    if (ch === "!" && src[i + 1] === "[") {
      const link = readLink(src, i + 1);
      if (link) {
        flush();
        out.push({ type: "image", src: link.href, alt: link.text });
        i = link.end;
        continue;
      }
    }
    if (ch === "[") {
      const link = readLink(src, i);
      if (link) {
        flush();
        const node = /** @type {Inline} */ ({
          type: "link",
          href: link.href,
          children: parseInline(link.text),
        });
        if (link.title) /** @type {any} */ (node).title = link.title;
        out.push(node);
        i = link.end;
        continue;
      }
    }
    if (ch === "<") {
      const auto = src.slice(i).match(/^<((?:https?:|mailto:)[^\s>]+)>/);
      if (auto) {
        flush();
        out.push({
          type: "link",
          href: auto[1],
          children: [{ type: "text", text: auto[1].replace(/^mailto:/, "") }],
        });
        i += auto[0].length;
        continue;
      }
    }
    if (ch === "*" || ch === "_") {
      const double = src[i + 1] === ch;
      const marker = double ? ch + ch : ch;
      const close = findClose(src, i + marker.length, marker);
      if (close > 0 && close > i + marker.length) {
        flush();
        out.push({
          type: double ? "strong" : "em",
          children: parseInline(src.slice(i + marker.length, close)),
        });
        i = close + marker.length;
        continue;
      }
    }
    if (ch === "\n") {
      if (buf.endsWith("  ")) {
        buf = buf.trimEnd();
        flush();
        out.push({ type: "br" });
      } else buf += " ";
      i++;
      continue;
    }
    buf += ch;
    i++;
  }
  flush();
  return out;
}

/**
 * @param {string} src
 * @param {number} from
 * @param {string} marker
 */
function findClose(src, from, marker) {
  let i = from;
  while (i < src.length) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src[i] === "`") {
      const end = src.indexOf("`", i + 1);
      if (end < 0) return -1;
      i = end + 1;
      continue;
    }
    if (src.startsWith(marker, i) && !/\s/.test(src[i - 1] ?? "")) return i;
    i++;
  }
  return -1;
}

/**
 * Reads `[text](href "title")` starting at `[`.
 * @param {string} src
 * @param {number} from
 * @returns {{ text: string, href: string, title?: string, end: number } | null}
 */
function readLink(src, from) {
  let depth = 0;
  let i = from;
  for (; i < src.length; i++) {
    if (src[i] === "\\") {
      i++;
      continue;
    }
    if (src[i] === "[") depth++;
    else if (src[i] === "]") {
      depth--;
      if (depth === 0) break;
    }
  }
  if (depth !== 0 || src[i + 1] !== "(") return null;
  const text = src.slice(from + 1, i);
  let j = i + 2;
  let paren = 1;
  for (; j < src.length; j++) {
    if (src[j] === "(") paren++;
    else if (src[j] === ")") {
      paren--;
      if (paren === 0) break;
    }
  }
  if (paren !== 0) return null;
  const inside = src.slice(i + 2, j).trim();
  const m = inside.match(/^(<[^>]*>|\S+)(?:\s+"([^"]*)")?$/);
  if (!m) return null;
  const href = m[1].replace(/^<|>$/g, "");
  return m[2] === undefined ? { text, href, end: j + 1 } : { text, href, title: m[2], end: j + 1 };
}

/**
 * Plain text of a whole document (for the search index).
 * @param {Block[]} blocks
 * @returns {string}
 */
export function blocksText(blocks) {
  /** @type {string[]} */
  const parts = [];
  for (const b of blocks) {
    switch (b.type) {
      case "heading":
      case "paragraph":
        parts.push(inlineText(b.children));
        break;
      case "code":
        parts.push(b.text);
        break;
      case "list":
        for (const it of b.items) parts.push(blocksText(it.children));
        break;
      case "table":
        parts.push(b.header.map(inlineText).join(" "));
        for (const r of b.rows) parts.push(r.map(inlineText).join(" "));
        break;
      case "blockquote":
        parts.push(blocksText(b.children));
        break;
      default:
        break;
    }
  }
  return parts.join("\n");
}
