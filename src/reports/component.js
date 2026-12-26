// "report" container: a printable document made of a header band, ordered sections (any
// registered component) and a running footer. Export goes through each child's `exportModel()`
// so PDF, Excel, HTML and print all derive from the same data the screen rendered.

import { Component } from "../core/component.js";
import { download, el, ensureStyles } from "../core/dom.js";
import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { formatValue } from "../core/format.js";
import { mountChild } from "../core/render.js";
import { isSafeUrl } from "../core/sanitize.js";
import { buildHtml } from "./html.js";
import { collectTables, headerModel, pageGeometry, runningText, tableToCsv } from "./model.js";
import { buildPdfDefinition, renderPdf } from "./pdf.js";
import { buildWorkbookModel, renderXlsx } from "./xlsx.js";

/** @typedef {import("../core/registry.js").ExportModel & { pageBreak?: string, sectionTitle?: string }} ReportSection */
/**
 * @typedef {Object} ReportModel
 * @property {import("./model.js").HeaderModel} header
 * @property {Record<string, unknown>} page
 * @property {ReportSection[]} sections
 * @property {{ left?: string, center?: string, right?: string }} footer
 * @property {{ left?: string, center?: string, right?: string }} pageHeader
 * @property {string} [watermark]
 * @property {string} locale
 * @property {string} dateText
 * @property {Record<string, string>} colors primary, text, muted, border, surface, positive, negative
 * @property {string} fontFamily
 * @property {number} fontSize
 * @property {string} [currency]
 */

const CSS = `
.cc-report{background:var(--cc-color-background);color:var(--cc-color-text)}
.cc-report>.cc-body{display:block}
.cc-report-preview{box-shadow:0 2px 12px rgba(15,23,42,.18);margin:16px auto;box-sizing:border-box;background:var(--cc-color-background);color:var(--cc-color-text)}
.cc-rp-toolbar{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.cc-rp-toolbar button{font:inherit;font-size:.9em;padding:4px 10px;border:1px solid var(--cc-color-border);border-radius:6px;background:var(--cc-color-surface);color:inherit;cursor:pointer}
.cc-rp-head{display:flex;gap:16px;align-items:flex-start;border-bottom:2px solid var(--cc-color-primary);padding-bottom:10px;margin-bottom:14px}
.cc-rp-head img{max-height:56px;max-width:160px}
.cc-rp-head .cc-rp-title{margin:0;font-size:1.6em;line-height:1.2}
.cc-rp-head .cc-rp-subtitle{margin:2px 0 0;font-size:1em;font-weight:500;color:var(--cc-color-muted)}
.cc-rp-company{margin-left:auto;text-align:right;font-size:.9em;color:var(--cc-color-muted);white-space:pre-line}
.cc-rp-meta{display:grid;grid-template-columns:max-content 1fr;gap:2px 12px;font-size:.9em;margin:0 0 14px}
.cc-rp-meta dt{color:var(--cc-color-muted)}.cc-rp-meta dd{margin:0}
.cc-rp-section{margin-bottom:18px;break-inside:avoid}
.cc-rp-section>h3{font-size:1.05em;margin:0 0 6px}
.cc-rp-section .cc-root{padding:0}
.cc-rp-foot{display:flex;justify-content:space-between;gap:12px;font-size:.85em;color:var(--cc-color-muted);border-top:1px solid var(--cc-color-border);padding-top:6px;margin-top:12px}
.cc-rp-wm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:5em;font-weight:700;color:rgba(100,116,139,.08);transform:rotate(-30deg);pointer-events:none;overflow:hidden}
.cc-report{position:relative}
@media print{.cc-rp-toolbar{display:none}.cc-rp-section{break-inside:avoid}.cc-rp-break-before{break-before:page}.cc-rp-break-after{break-after:page}}
`;

export class ReportComponent extends Component {
  static type = "report";
  /** @type {import("../core/registry.js").ComponentInstance[]} */
  children = [];
  /** @type {HTMLIFrameElement|null} */
  printFrame = null;

  /** @param {HTMLElement} target */
  mount(target) {
    ensureStyles("cc-report", CSS);
    target.classList.add("cc-report");
    const page = /** @type {Record<string, unknown>} */ (this.spec.page ?? {});
    if (page.preview) {
      const g = pageGeometry(page);
      target.classList.add("cc-report-preview");
      target.style.width = `${g.width}mm`;
      target.style.minHeight = `${g.height}mm`;
      target.style.padding =
        `${g.margins.top}mm ${g.margins.right}mm ${g.margins.bottom}mm ${g.margins.left}mm`;
    }
    super.mount(target);
  }

  /** `page` describes paper here, not pagination. */
  pipelineSpec() {
    const { page: _page, ...rest } = this.spec;
    return rest;
  }

  /** @returns {import("./model.js").HeaderModel} */
  header() {
    const labels = /** @type {Record<string, string>} */ ({});
    for (const t of collectTables(this.sectionModelsSync())) {
      for (const c of t.columns) labels[c.key] = c.header;
    }
    const spec = /** @type {Record<string, any>} */ ({
      ...this.spec,
      title: this.text(this.spec.title),
      subtitle: this.text(this.spec.subtitle),
    });
    return headerModel(spec, { locale: this.ctx.locale, filters: this.ctx.filters, labels });
  }

  /** Synchronous models (charts/containers may be async; those are skipped here). */
  sectionModelsSync() {
    /** @type {import("../core/registry.js").ExportModel[]} */
    const out = [];
    for (const child of this.children) {
      const m = child.exportModel?.();
      if (m && !(m instanceof Promise)) out.push(m);
    }
    return out;
  }

  renderHeader() {
    if (!this.el) return;
    if (this.spec.showToolbar) {
      const bar = el("div", { class: "cc-rp-toolbar" });
      for (
        const [label, format] of [["PDF", "pdf"], ["Excel", "xlsx"], ["HTML", "html"], [
          "CSV",
          "csv",
        ], ["Yazdır", "print"]]
      ) {
        const b = el("button", { text: label, attrs: { type: "button" } });
        b.addEventListener("click", () => {
          const run = format === "print" ? this.print() : this.download(format);
          run.catch((err) => this.ctx.reportError(err));
        });
        bar.append(b);
      }
      this.el.append(bar);
    }
    const h = headerModel(
      { ...this.spec, title: this.text(this.spec.title), subtitle: this.text(this.spec.subtitle) },
      { locale: this.ctx.locale, filters: this.ctx.filters },
    );
    const head = el("div", { class: "cc-rp-head" });
    if (h.logo && isSafeUrl(h.logo, { allowDataImage: true })) {
      head.append(el("img", { attrs: { src: h.logo, alt: "" } }));
    }
    const titles = el("div", { children: [el("h2", { class: "cc-rp-title", text: h.title })] });
    if (h.subtitle) titles.append(el("p", { class: "cc-rp-subtitle", text: h.subtitle }));
    head.append(titles);
    const company = [
      h.company.name,
      h.company.address,
      h.company.taxOffice && h.company.taxId
        ? `${h.company.taxOffice} V.D. ${h.company.taxId}`
        : h.company.taxId,
      h.company.phone,
      h.company.email,
    ].filter(Boolean).join("\n");
    if (company) head.append(el("div", { class: "cc-rp-company", text: company }));
    this.el.append(head);
    if (h.meta.length) {
      const dl = el("dl", { class: "cc-rp-meta" });
      for (const m of h.meta) {
        dl.append(el("dt", { text: m.label }), el("dd", { text: m.value }));
      }
      this.el.append(dl);
    }
    if (typeof this.spec.watermark === "string" && this.spec.watermark) {
      this.el.append(el("div", { class: "cc-rp-wm", text: this.text(this.spec.watermark) }));
    }
  }

  /** @param {import("../core/data/pipeline.js").PipelineResult} result */
  renderContent(result) {
    const body = this.body;
    if (!body) return;
    for (const child of this.children) child.destroy();
    this.children = [];
    this.el?.querySelector(".cc-rp-foot")?.remove();
    const specs = /** @type {Record<string, unknown>[]} */ (this.spec.components ?? []);
    /** @type {Promise<unknown>[]} */
    const pending = [];
    /** @type {(import("../core/registry.js").ComponentInstance | undefined)[]} */
    const mounted = new Array(specs.length);
    specs.forEach((childSpec, index) => {
      const section = el("section", { class: "cc-rp-section" });
      if (childSpec.pageBreak === "before") section.classList.add("cc-rp-break-before");
      if (childSpec.pageBreak === "after") section.classList.add("cc-rp-break-after");
      if (typeof childSpec.sectionTitle === "string") {
        section.append(el("h3", { text: this.text(childSpec.sectionTitle) }));
      }
      const slot = el("div");
      section.append(slot);
      body.append(section);
      const { pageBreak: _pb, sectionTitle: _st, ...rest } = childSpec;
      const withData = this.spec.inheritData !== false && !rest.data && !rest.datasource
        ? { ...rest, data: result.rows }
        : rest;
      pending.push(
        mountChild(this.ctx, withData, slot, this).then((instance) => {
          if (instance) {
            mounted[index] = instance;
            /** @type {any} */ (instance).sectionMeta = {
              pageBreak: childSpec.pageBreak,
              sectionTitle: typeof childSpec.sectionTitle === "string"
                ? this.text(childSpec.sectionTitle)
                : undefined,
            };
            this.children.push(instance); // destroyable at once; reordered when all settle
          }
        }),
      );
    });
    // Children resolve in load order (charts load ECharts lazily); keep the spec order.
    this.sectionsReady = Promise.all(pending).then(() => {
      this.children = mounted.filter((c) => c !== undefined);
    });
    this.renderFooter();
  }

  renderFooter() {
    if (!this.el) return;
    const f = /** @type {Record<string, string>} */ (this.spec.footer ?? {});
    const vars = { page: 1, pages: 1, date: this.dateText(), title: this.text(this.spec.title) };
    const texts = [
      runningText(f.left, vars),
      runningText(f.center, vars),
      runningText(f.right, vars),
    ];
    if (!texts.some(Boolean)) return;
    this.el.append(
      el("div", { class: "cc-rp-foot", children: texts.map((t) => el("span", { text: t })) }),
    );
  }

  dateText() {
    const d = this.spec.date;
    if (d === false) return "";
    return formatValue(d === true || d === undefined ? new Date() : d, "date", {
      locale: this.ctx.locale,
    });
  }

  /** @type {Promise<void>} */
  sectionsReady = Promise.resolve();

  /**
   * Full report model (waits for every section, including charts).
   * @returns {Promise<ReportModel>}
   */
  async buildModel() {
    await this.sectionsReady;
    /** @type {ReportSection[]} */
    const sections = [];
    for (const child of this.children) {
      const m = await child.exportModel?.();
      if (!m) continue;
      const meta = /** @type {any} */ (child).sectionMeta ?? {};
      sections.push({ ...m, pageBreak: meta.pageBreak, sectionTitle: meta.sectionTitle });
    }
    const colors = this.ctx.theme.colors ?? {};
    const page = /** @type {Record<string, unknown>} */ (this.spec.page ?? {});
    return {
      header: this.header(),
      page,
      sections,
      footer: /** @type {any} */ (this.spec.footer ?? {}),
      pageHeader: /** @type {any} */ (this.spec.header ?? {}),
      watermark: typeof this.spec.watermark === "string"
        ? this.text(this.spec.watermark)
        : undefined,
      locale: this.ctx.locale,
      dateText: this.dateText(),
      colors: {
        primary: colors.primary ?? "#2563eb",
        text: "#0f172a",
        muted: "#64748b",
        border: "#e2e8f0",
        surface: "#f1f5f9",
        positive: colors.positive ?? "#15803d",
        negative: colors.negative ?? "#b91c1c",
      },
      fontFamily: typeof this.spec.fontFamily === "string"
        ? this.spec.fontFamily
        : "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      fontSize: typeof this.spec.fontSize === "number" ? this.spec.fontSize : 10,
      currency: typeof this.spec.currency === "string" ? this.spec.currency : undefined,
    };
  }

  /**
   * @param {string} format "pdf" | "xlsx" | "html" | "csv" | "json" | "model"
   * @param {{ separator?: string }} [opts]
   * @returns {Promise<Blob|string>}
   */
  async export(format = "pdf", opts = {}) {
    const model = await this.buildModel();
    switch (format) {
      case "model":
      case "json":
        return JSON.stringify(model, null, 2);
      case "html":
        return new Blob([buildHtml(model)], { type: "text/html;charset=utf-8" });
      case "pdf":
        return renderPdf(buildPdfDefinition(model));
      case "xlsx":
        return renderXlsx(buildWorkbookModel(model));
      case "csv": {
        const tables = collectTables(model.sections);
        if (!tables.length) {
          throw new CodlookChartError(
            ErrorCodes.EXPORT_FAILED,
            "Report has no table to export as CSV",
          );
        }
        const text = "\ufeff" +
          tables.map((t) => (t.title ? `${t.title}\n` : "") + tableToCsv(t, opts.separator ?? ";"))
            .join("\n\n");
        return new Blob([text], { type: "text/csv;charset=utf-8" });
      }
      default:
        throw new CodlookChartError(
          ErrorCodes.EXPORT_FAILED,
          `Unsupported report export format "${format}"`,
        );
    }
  }

  /**
   * Exports and triggers a browser download.
   * @param {string} format
   */
  async download(format) {
    const out = await this.export(format);
    const base = typeof this.spec.fileName === "string" && this.spec.fileName
      ? this.spec.fileName
      : (this.text(this.spec.title) || "rapor").replace(/[^\p{L}\p{N}_-]+/gu, "_");
    const ext = format === "json" || format === "model" ? "json" : format;
    download(out, `${base}.${ext}`, typeof out === "string" ? "application/json" : undefined);
  }

  /**
   * Opens the browser print dialog with the standalone HTML rendering of the report (same page
   * size, margins and header/footer rules as the HTML export).
   */
  async print() {
    const model = await this.buildModel();
    const html = buildHtml(model);
    this.printFrame?.remove();
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
    document.body.append(frame);
    this.printFrame = frame;
    await new Promise((resolve) => {
      frame.addEventListener("load", () => resolve(undefined), { once: true });
      frame.srcdoc = html;
    });
    const win = frame.contentWindow;
    if (!win) throw new CodlookChartError(ErrorCodes.EXPORT_FAILED, "Print frame unavailable");
    win.focus();
    win.print();
    return html;
  }

  /** @returns {Promise<import("../core/registry.js").GroupModel>} */
  async exportModel() {
    const model = await this.buildModel();
    return { kind: "group", layout: "column", title: model.header.title, items: model.sections };
  }

  resize() {
    for (const child of this.children) child.resize?.();
  }

  destroy() {
    for (const child of this.children) child.destroy();
    this.children = [];
    this.printFrame?.remove();
    this.printFrame = null;
    super.destroy();
  }
}
