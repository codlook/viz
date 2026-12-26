// Renders the markdown AST into DOM nodes with the core `el()` helper: no innerHTML anywhere.
import { el } from "../../src/core/dom.js";
import { isSafeUrl } from "../../src/core/sanitize.js";

/** @typedef {import("./markdown.js").Block} Block */
/** @typedef {import("./markdown.js").Inline} Inline */

/**
 * @typedef {{
 *   resolveLink?: (href: string) => { href: string, external: boolean },
 *   codeBlock?: (lang: string, meta: string, text: string) => Element | null | undefined,
 *   headingLinks?: boolean,
 *   lang?: "tr" | "en",
 * }} RenderOptions
 */

/** Labels of the renderer's own controls (copy button, heading links) per language. */
export const MD_LABELS = {
  tr: { copy: "Kopyala", copied: "Kopyalandı", copyFailed: "Kopyalanamadı", link: "Bağlantı" },
  en: { copy: "Copy", copied: "Copied", copyFailed: "Copy failed", link: "Link" },
};

/** Callout labels (`> **Not:** …`) recognised in both languages, mapped to one CSS class each. */
const CALLOUTS = {
  not: "not",
  uyarı: "uyari",
  ipucu: "ipucu",
  önemli: "onemli",
  note: "not",
  warning: "uyari",
  tip: "ipucu",
  important: "onemli",
};

/**
 * @param {Block[]} blocks
 * @param {RenderOptions} [opts]
 * @returns {DocumentFragment}
 */
export function renderBlocks(blocks, opts = {}) {
  const frag = document.createDocumentFragment();
  for (const b of blocks) frag.append(renderBlock(b, opts));
  return frag;
}

/**
 * @param {Block} b
 * @param {RenderOptions} opts
 * @returns {Element}
 */
function renderBlock(b, opts) {
  switch (b.type) {
    case "heading": {
      const h = el(`h${b.level}`, {
        attrs: { id: b.id },
        children: renderInlines(b.children, opts),
      });
      if (opts.headingLinks !== false && b.level >= 2) {
        const target = opts.resolveLink ? opts.resolveLink(`#${b.id}`).href : `#${b.id}`;
        h.append(
          el("a", {
            class: "md-anchor",
            attrs: { href: target, "aria-label": MD_LABELS[opts.lang ?? "tr"].link },
            text: "#",
          }),
        );
      }
      return h;
    }
    case "paragraph":
      return el("p", { children: renderInlines(b.children, opts) });
    case "code": {
      const custom = opts.codeBlock?.(b.lang, b.meta, b.text);
      if (custom) return custom;
      return codeElement(b.lang, b.text, opts.lang);
    }
    case "list": {
      const list = el(b.ordered ? "ol" : "ul");
      if (b.ordered && b.start !== 1) list.setAttribute("start", String(b.start));
      for (const item of b.items) {
        const li = el("li");
        if (item.checked !== undefined) {
          li.className = "md-task";
          li.append(
            el("input", {
              attrs: { type: "checkbox", disabled: "", ...(item.checked ? { checked: "" } : {}) },
            }),
          );
        }
        for (const child of item.children) {
          // Tight lists: unwrap single paragraphs.
          if (child.type === "paragraph") li.append(...renderInlines(child.children, opts));
          else li.append(renderBlock(child, opts));
        }
        list.append(li);
      }
      return list;
    }
    case "table": {
      const table = el("table", { class: "md-table" });
      const thead = el("thead");
      const tr = el("tr");
      b.header.forEach((cell, i) => {
        const th = el("th", { children: renderInlines(cell, opts) });
        if (b.aligns[i]) th.style.textAlign = /** @type {string} */ (b.aligns[i]);
        tr.append(th);
      });
      thead.append(tr);
      const tbody = el("tbody");
      for (const row of b.rows) {
        const r = el("tr");
        row.forEach((cell, i) => {
          const td = el("td", { children: renderInlines(cell, opts) });
          if (b.aligns[i]) td.style.textAlign = /** @type {string} */ (b.aligns[i]);
          r.append(td);
        });
        tbody.append(r);
      }
      table.append(thead, tbody);
      return el("div", { class: "md-table-wrap", children: [table] });
    }
    case "blockquote": {
      const quote = el("blockquote");
      quote.append(renderBlocks(b.children, opts));
      const first = quote.querySelector("p > strong:first-child");
      const label = first?.textContent?.replace(/:$/, "").toLocaleLowerCase("tr");
      const cls = label && Object.hasOwn(CALLOUTS, label)
        ? CALLOUTS[/** @type {keyof typeof CALLOUTS} */ (label)]
        : "";
      if (cls) quote.classList.add(`md-${cls}`);
      return quote;
    }
    case "hr":
      return el("hr");
  }
}

/**
 * @param {Inline[]} inlines
 * @param {RenderOptions} opts
 * @returns {(Node|string)[]}
 */
export function renderInlines(inlines, opts) {
  return inlines.map((n) => {
    switch (n.type) {
      case "text":
        return n.text;
      case "code":
        return el("code", { text: n.text });
      case "strong":
        return el("strong", { children: renderInlines(n.children, opts) });
      case "em":
        return el("em", { children: renderInlines(n.children, opts) });
      case "br":
        return el("br");
      case "image": {
        if (!isSafeUrl(n.src)) return el("span", { class: "md-blocked", text: n.alt });
        return el("img", { attrs: { src: n.src, alt: n.alt, loading: "lazy" } });
      }
      case "link": {
        const resolved = opts.resolveLink
          ? opts.resolveLink(n.href)
          : { href: n.href, external: /^https?:/.test(n.href) };
        if (!isSafeUrl(resolved.href)) {
          return el("span", { class: "md-blocked", children: renderInlines(n.children, opts) });
        }
        /** @type {Record<string, string>} */
        const attrs = { href: resolved.href };
        if (n.title) attrs.title = n.title;
        if (resolved.external) {
          attrs.target = "_blank";
          attrs.rel = "noopener";
        }
        return el("a", { attrs, children: renderInlines(n.children, opts) });
      }
    }
  });
}

/**
 * Code block with language label, lightweight token colouring and a copy button.
 * @param {string} lang
 * @param {string} text
 * @param {"tr"|"en"} [uiLang] language of the copy button label
 */
export function codeElement(lang, text, uiLang = "tr") {
  const L = MD_LABELS[/** @type {"tr"|"en"} */ (uiLang)] ?? MD_LABELS.tr;
  const code = el("code", { class: lang ? `language-${lang}` : "" });
  code.append(...highlight(lang, text));
  const pre = el("pre", { children: [code] });
  const copy = el("button", {
    class: "md-copy",
    attrs: { type: "button", title: L.copy },
    text: L.copy,
  });
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = L.copied;
    } catch {
      copy.textContent = L.copyFailed;
    }
    setTimeout(() => (copy.textContent = L.copy), 1500);
  });
  return el("div", {
    class: "md-code",
    attrs: { "data-lang": lang || "" },
    children: [lang ? el("span", { class: "md-lang", text: lang }) : null, copy, pre],
  });
}

const JS_KEYWORDS = new Set(
  "import export from const let var function return await async new class extends if else for of in while switch case break default throw try catch finally typeof instanceof this null undefined true false static"
    .split(" "),
);

/**
 * Tokenises JSON / JS / HTML / shell well enough for reading; unknown languages are plain text.
 * @param {string} lang
 * @param {string} text
 * @returns {(Node|string)[]}
 */
export function highlight(lang, text) {
  if (lang === "json" || lang === "json5") {
    return tokenize(
      text,
      /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)|\b(true|false|null)\b/g,
      (m) => {
        if (m[1]) {
          return el("span", { class: m[2] ? "tk-key" : "tk-str", text: m[1] + (m[2] ?? "") });
        }
        if (m[3]) return el("span", { class: "tk-num", text: m[3] });
        return el("span", { class: "tk-kw", text: m[4] });
      },
    );
  }
  if (lang === "js" || lang === "javascript" || lang === "ts") {
    return tokenize(
      text,
      /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_$][\w$]*)\b/g,
      (m) => {
        if (m[1]) return el("span", { class: "tk-cmt", text: m[1] });
        if (m[2]) return el("span", { class: "tk-str", text: m[2] });
        if (m[3]) return el("span", { class: "tk-num", text: m[3] });
        return JS_KEYWORDS.has(m[4]) ? el("span", { class: "tk-kw", text: m[4] }) : m[4];
      },
    );
  }
  if (lang === "html" || lang === "xml") {
    return tokenize(text, /(<!--[\s\S]*?-->)|(<\/?[\w-]+)|("[^"]*")|(\/?>)/g, (m) => {
      if (m[1]) return el("span", { class: "tk-cmt", text: m[1] });
      if (m[2] || m[4]) return el("span", { class: "tk-tag", text: m[2] || m[4] });
      return el("span", { class: "tk-str", text: m[3] });
    });
  }
  if (lang === "sh" || lang === "bash" || lang === "powershell") {
    return tokenize(
      text,
      /(#[^\n]*)|("[^"]*"|'[^']*')/g,
      (m) => el("span", { class: m[1] ? "tk-cmt" : "tk-str", text: m[1] || m[2] }),
    );
  }
  return [text];
}

/**
 * @param {string} text
 * @param {RegExp} re
 * @param {(m: RegExpExecArray) => Node|string} mk
 */
function tokenize(text, re, mk) {
  /** @type {(Node|string)[]} */
  const out = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const idx = /** @type {number} */ (m.index);
    if (idx > last) out.push(text.slice(last, idx));
    out.push(mk(/** @type {RegExpExecArray} */ (m)));
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
