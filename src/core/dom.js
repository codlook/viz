// Tiny DOM helpers. All text goes through textContent; innerHTML is never used with data.

/**
 * @param {string} tag
 * @param {{ class?: string, text?: string, attrs?: Record<string, string>, style?: Record<string, string>, children?: (Node|string|null|undefined)[] }} [opts]
 * @returns {HTMLElement}
 */
export function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.class) node.className = opts.class;
  if (opts.text !== undefined) node.textContent = opts.text;
  if (opts.attrs) { for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v); }
  if (opts.style) { for (const [k, v] of Object.entries(opts.style)) node.style.setProperty(k, v); }
  if (opts.children) {
    for (const child of opts.children) {
      if (child === null || child === undefined) continue;
      node.append(typeof child === "string" ? document.createTextNode(child) : child);
    }
  }
  return node;
}

/**
 * Removes all children.
 * @param {Element} node
 */
export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

/**
 * Resolves a selector or element to an element, or returns null.
 * @param {string|Element|null|undefined} target
 * @returns {HTMLElement|null}
 */
export function resolveElement(target) {
  if (!target) return null;
  if (typeof target === "string") return document.querySelector(target);
  return /** @type {HTMLElement} */ (target);
}

/** @type {Set<string>} */
const injected = new Set();

/**
 * Injects a stylesheet once per document. Component modules ship their CSS as strings so no
 * bundler or separate CSS file is needed. Supports CSP nonces via `setStyleNonce`.
 * @param {string} id
 * @param {string} css
 */
export function ensureStyles(id, css) {
  if (typeof document === "undefined" || injected.has(id)) return;
  if (document.querySelector(`style[data-lc-style="${id}"]`)) {
    injected.add(id);
    return;
  }
  const style = document.createElement("style");
  style.dataset.lcStyle = id;
  if (styleNonce) style.setAttribute("nonce", styleNonce);
  style.textContent = css;
  document.head.append(style);
  injected.add(id);
}

/** @type {string} */
let styleNonce = "";
/** @param {string} nonce */
export function setStyleNonce(nonce) {
  styleNonce = nonce;
}

/**
 * Observes element size and calls back with a debounce on animation frame.
 * @param {Element} target
 * @param {() => void} fn
 * @returns {() => void} disconnect
 */
export function observeResize(target, fn) {
  if (typeof ResizeObserver === "undefined") return () => {};
  let frame = 0;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fn);
  });
  ro.observe(target);
  return () => {
    cancelAnimationFrame(frame);
    ro.disconnect();
  };
}

/**
 * Triggers a browser download for a Blob or string.
 * @param {Blob|string} content
 * @param {string} filename
 * @param {string} [mime]
 */
export function download(content, filename, mime = "application/octet-stream") {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
