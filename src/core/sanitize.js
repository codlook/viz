// HTML sanitizer (allow-list, DOMParser based) and URL validation.

import { CodlookChartError, ErrorCodes } from "./errors.js";

const ALLOWED_TAGS = new Set([
  "a",
  "abbr",
  "b",
  "blockquote",
  "br",
  "caption",
  "code",
  "col",
  "colgroup",
  "dd",
  "del",
  "div",
  "dl",
  "dt",
  "em",
  "figcaption",
  "figure",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "img",
  "ins",
  "kbd",
  "li",
  "mark",
  "ol",
  "p",
  "pre",
  "q",
  "s",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "u",
  "ul",
]);

const GLOBAL_ATTRS = new Set(["class", "title", "lang", "dir", "id"]);
/** @type {Record<string, Set<string>>} */
const TAG_ATTRS = {
  a: new Set(["href", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height", "loading"]),
  td: new Set(["colspan", "rowspan"]),
  th: new Set(["colspan", "rowspan", "scope"]),
  col: new Set(["span"]),
  ol: new Set(["start", "type"]),
};
const URL_ATTRS = new Set(["href", "src"]);

/**
 * Returns true when a URL is safe to use in href/src. Allows http(s), mailto, tel,
 * same-origin relative paths and (for images only, opt-in) base64 raster data:image/* URLs.
 * SVG data URLs are never allowed: they can carry scripts when navigated to.
 * @param {string} url
 * @param {{ allowDataImage?: boolean }} [opts]
 */
export function isSafeUrl(url, opts = {}) {
  const s = String(url).trim();
  if (!s) return false;
  if (/^(javascript|vbscript|file):/i.test(s)) return false;
  if (/^data:/i.test(s)) {
    return Boolean(opts.allowDataImage) &&
      /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(s);
  }
  if (/^(https?:|mailto:|tel:)/i.test(s)) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return false; // any other scheme
  return true; // relative or protocol-relative-less path
}

/**
 * Throws when a URL is not acceptable for network requests (http/https or relative only).
 * @param {string} url
 * @param {string} [path]
 */
export function assertRequestUrl(url, path) {
  const s = String(url).trim();
  if (
    !s || /^(javascript|vbscript|file|data|blob):/i.test(s) ||
    (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:/i.test(s))
  ) {
    throw new CodlookChartError(ErrorCodes.UNSAFE_URL, `URL not allowed: ${s}`, { path });
  }
}

/**
 * Sanitizes an HTML string using an allow-list. Removes scripts, event handlers, styles,
 * unknown tags (keeping their text) and unsafe URLs. Returns a DocumentFragment.
 * @param {string} html
 * @param {{ allowDataImage?: boolean }} [opts]
 * @returns {DocumentFragment}
 */
export function sanitizeToFragment(html, opts = {}) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const fragment = document.createDocumentFragment();
  for (const child of [...doc.body.childNodes]) {
    const clean = cleanNode(child, opts);
    if (clean) fragment.append(clean);
  }
  return fragment;
}

/**
 * Sanitizes an HTML string and returns safe HTML text.
 * @param {string} html
 * @param {{ allowDataImage?: boolean }} [opts]
 */
export function sanitizeHtml(html, opts = {}) {
  const div = document.createElement("div");
  div.append(sanitizeToFragment(html, opts));
  return div.innerHTML;
}

/**
 * @param {Node} node
 * @param {{ allowDataImage?: boolean }} opts
 * @returns {Node|null}
 */
function cleanNode(node, opts) {
  if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent ?? "");
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const src = /** @type {Element} */ (node);
  const tag = src.tagName.toLowerCase();
  if (
    tag === "script" || tag === "style" || tag === "iframe" || tag === "object" ||
    tag === "embed" ||
    tag === "template" || tag === "svg" || tag === "math" || tag === "form" || tag === "input" ||
    tag === "button" || tag === "textarea" || tag === "select"
  ) {
    return null;
  }
  if (!ALLOWED_TAGS.has(tag)) {
    // Unknown tag: keep children, drop wrapper.
    const frag = document.createDocumentFragment();
    for (const child of [...src.childNodes]) {
      const clean = cleanNode(child, opts);
      if (clean) frag.append(clean);
    }
    return frag;
  }
  const out = document.createElement(tag);
  for (const attr of [...src.attributes]) {
    const name = attr.name.toLowerCase();
    if (name.startsWith("on")) continue;
    const allowed = GLOBAL_ATTRS.has(name) || TAG_ATTRS[tag]?.has(name);
    if (!allowed) continue;
    if (
      URL_ATTRS.has(name) &&
      !isSafeUrl(attr.value, { allowDataImage: tag === "img" && opts.allowDataImage })
    ) continue;
    out.setAttribute(name, attr.value);
  }
  if (tag === "a" && out.getAttribute("target") === "_blank") {
    out.setAttribute("rel", "noopener noreferrer");
  }
  for (const child of [...src.childNodes]) {
    const clean = cleanNode(child, opts);
    if (clean) out.append(clean);
  }
  return out;
}
