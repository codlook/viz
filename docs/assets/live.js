// Live example block: a JSON editor beside the rendered output. Every edit re-renders through the
// public `render()` API, so what the reader sees is exactly what the library does.
import { render } from "../../src/index.js";
import { el } from "../../src/core/dom.js";

/** @type {Set<LiveBlock>} */
export const liveBlocks = new Set();

/**
 * @typedef {{
 *   spec: string | Record<string, unknown>,
 *   theme?: string,
 *   height?: number,
 *   editable?: boolean,
 *   layout?: "split" | "stack",
 *   onOpenPlayground?: (specText: string) => void,
 *   debounceMs?: number,
 *   lang?: "tr" | "en",
 * }} LiveOptions
 */

/** Labels of the live block's controls and status line per language. */
export const LIVE_LABELS = {
  tr: {
    editor: "JSON tanımı",
    reset: "Sıfırla",
    copy: "JSON kopyala",
    copied: "Kopyalandı",
    copyFailed: "Kopyalanamadı",
    open: "Playground'da aç",
    jsonError: "JSON hatası",
    valid: "Geçerli tanım · her değişiklikte yeniden çizilir",
  },
  en: {
    editor: "JSON spec",
    reset: "Reset",
    copy: "Copy JSON",
    copied: "Copied",
    copyFailed: "Copy failed",
    open: "Open in playground",
    jsonError: "JSON error",
    valid: "Valid spec · re-rendered on every change",
  },
};

export class LiveBlock {
  /**
   * @param {HTMLElement} container
   * @param {LiveOptions} opts
   */
  constructor(container, opts) {
    this.container = container;
    this.opts = opts;
    this.theme = opts.theme ?? "light";
    this.labels = LIVE_LABELS[opts.lang ?? "tr"] ?? LIVE_LABELS.tr;
    this.initial = typeof opts.spec === "string" ? opts.spec : JSON.stringify(opts.spec, null, 2);
    /** @type {import("../../src/core/render.js").Handle|null} */
    this.handle = null;
    /** @type {number|undefined} */
    this.timer = undefined;
    const editable = opts.editable !== false;
    this.editor = /** @type {HTMLTextAreaElement} */ (el("textarea", {
      class: "lv-editor",
      attrs: {
        spellcheck: "false",
        "aria-label": this.labels.editor,
        ...(editable ? {} : { readonly: "" }),
      },
    }));
    this.status = el("div", { class: "lv-status", attrs: { role: "status" } });
    this.output = el("div", { class: "lv-output" });
    this.editor.value = this.initial;
    this.editor.rows = Math.min(28, Math.max(6, this.initial.split("\n").length + 1));
    this.build();
    liveBlocks.add(this);
  }

  build() {
    this.container.classList.add("lv", this.opts.layout === "stack" ? "lv-stack" : "lv-split");
    if (this.opts.height) this.output.style.minHeight = `${this.opts.height}px`;
    const reset = el("button", {
      class: "lv-btn",
      attrs: { type: "button" },
      text: this.labels.reset,
    });
    reset.addEventListener("click", () => {
      this.editor.value = this.initial;
      this.schedule(0);
    });
    const copy = el("button", {
      class: "lv-btn",
      attrs: { type: "button" },
      text: this.labels.copy,
    });
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(this.editor.value);
        copy.textContent = this.labels.copied;
      } catch {
        copy.textContent = this.labels.copyFailed;
      }
      setTimeout(() => (copy.textContent = this.labels.copy), 1500);
    });
    const bar = el("div", {
      class: "lv-bar",
      children: [el("span", { class: "lv-label", text: "JSON" }), reset, copy],
    });
    if (this.opts.onOpenPlayground) {
      const open = el("button", {
        class: "lv-btn",
        attrs: { type: "button" },
        text: this.labels.open,
      });
      open.addEventListener("click", () => this.opts.onOpenPlayground?.(this.editor.value));
      bar.append(open);
    }
    this.container.append(
      el("div", { class: "lv-left", children: [bar, this.editor, this.status] }),
      el("div", { class: "lv-right", children: [this.output] }),
    );
    this.editor.addEventListener("input", () => this.schedule(this.opts.debounceMs ?? 300));
    this.editor.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const { selectionStart: s, selectionEnd: t } = this.editor;
        this.editor.setRangeText("  ", s, t, "end");
        this.schedule(this.opts.debounceMs ?? 300);
      }
    });
    this.apply();
  }

  /** @param {number} ms */
  schedule(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.apply(), ms);
  }

  /** Current editor text. */
  get text() {
    return this.editor.value;
  }

  /** @param {string} text */
  setText(text) {
    this.editor.value = text;
    this.apply();
  }

  /** Parses the editor and re-renders; errors are shown inline, never swallowed. */
  apply() {
    let spec;
    try {
      spec = JSON.parse(this.editor.value);
    } catch (err) {
      this.setStatus(`${this.labels.jsonError}: ${/** @type {Error} */ (err).message}`, "error");
      return;
    }
    this.handle?.destroy();
    this.handle = null;
    this.output.replaceChildren();
    const target = el("div", { class: "lv-target" });
    this.output.append(target);
    try {
      this.handle = render(target, spec, {
        theme: this.theme,
        onError: (/** @type {Error & { code?: string }} */ err) => {
          this.setStatus(`${err.code ?? "ERROR"}: ${err.message}`, "error");
        },
      });
      this.setStatus(this.labels.valid, "ok");
      this.handle.ready.catch(() => {});
    } catch (err) {
      const e = /** @type {Error & { code?: string }} */ (err);
      this.setStatus(`${e.code ?? "ERROR"}: ${e.message}`, "error");
    }
  }

  /**
   * @param {string} text
   * @param {"ok"|"error"} kind
   */
  setStatus(text, kind) {
    this.status.textContent = text;
    this.status.dataset.kind = kind;
  }

  /** @param {string} theme */
  setTheme(theme) {
    this.theme = theme;
    this.apply();
  }

  destroy() {
    clearTimeout(this.timer);
    this.handle?.destroy();
    this.handle = null;
    liveBlocks.delete(this);
  }
}

/**
 * @param {HTMLElement} container
 * @param {LiveOptions} opts
 */
export function createLive(container, opts) {
  return new LiveBlock(container, opts);
}

/** Destroys every live block inside `root` (called before a page is replaced). */
/** @param {Element} root */
export function destroyLiveIn(root) {
  for (const block of [...liveBlocks]) if (root.contains(block.container)) block.destroy();
}
