// "report" container: a printable document made of a header band, ordered sections (any
// registered component) and a running footer, or – when `bands` is given – a banded layout
// (report/page/group/detail bands with absolutely positioned items) paginated by the band
// engine. Parameters render as a form above the report. Export goes through each child's
// `exportModel()` and the resolved band pages, so PDF, Excel, Word, HTML and print all derive
// from the same data the screen rendered.

import { Component } from "../core/component.js";
import { download, el, ensureStyles } from "../core/dom.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { formatValue } from "../core/format.js";
import { translator } from "../core/i18n.js";
import { mountChild } from "../core/render.js";
import { isSafeUrl } from "../core/sanitize.js";
import { bandsToTable, layoutBands, resolvePages } from "./bands.js";
import { buildHtml } from "./html.js";
import { MESSAGES } from "./messages.js";
import {
  collectTables,
  headerModel,
  pageGeometry,
  runningText,
  tableToCsv,
  taxLine,
} from "./model.js";
import {
  coerceParam,
  initialParams,
  missingRequired,
  normalizeParameters,
  parameterOptions,
  parametersSummary,
} from "./parameters.js";
import { buildPdfDefinition, renderPdf } from "./pdf.js";
import { buildWorkbookModel, renderXlsx } from "./xlsx.js";

/** @typedef {import("../core/registry.js").ExportModel & { pageBreak?: string, sectionTitle?: string }} ReportSection */
/** @typedef {import("./bands.js").ResolvedItem} ResolvedItem */
/** @typedef {import("./bands.js").ResolvedPage} ResolvedPage */
/**
 * @typedef {Object} ReportModel
 * @property {import("./model.js").HeaderModel} header
 * @property {Record<string, unknown>} page
 * @property {ReportSection[]} sections
 * @property {ResolvedPage[]} [pages] Banded pages (component items already resolved to images/text).
 * @property {{ left?: string, center?: string, right?: string }} footer
 * @property {{ left?: string, center?: string, right?: string }} pageHeader
 * @property {{ pageHeader: boolean, pageFooter: boolean }} [bandedRunning] Which running bands the band layout already draws.
 * @property {string} [watermark]
 * @property {string} locale
 * @property {string} dateText
 * @property {Record<string, string>} colors primary, text, muted, border, surface, positive, negative
 * @property {string} fontFamily
 * @property {number} fontSize
 * @property {string} [currency]
 */

const MM_PX = 96 / 25.4;
const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%]+\)|[a-z]{3,20})$/i;

/** @param {unknown} c */
export function safeColor(c) {
  return typeof c === "string" && COLOR_RE.test(c.trim()) ? c.trim() : undefined;
}

const CSS = `
.cv-report{background:var(--cv-color-background);color:var(--cv-color-text)}
.cv-report>.cv-body{display:block}
.cv-report-preview{box-shadow:0 2px 12px rgba(15,23,42,.18);margin:16px auto;box-sizing:border-box;background:var(--cv-color-background);color:var(--cv-color-text)}
.cv-rp-toolbar{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.cv-rp-toolbar button{font:inherit;font-size:.9em;padding:4px 10px;border:1px solid var(--cv-color-border);border-radius:6px;background:var(--cv-color-surface);color:inherit;cursor:pointer}
.cv-rp-params{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end;padding:10px 12px;margin-bottom:12px;border:1px solid var(--cv-color-border);border-radius:8px;background:var(--cv-color-surface)}
.cv-rp-param{display:flex;flex-direction:column;gap:3px;font-size:.85em;min-width:120px}
.cv-rp-param>span{color:var(--cv-color-muted)}
.cv-rp-param input,.cv-rp-param select{font:inherit;padding:4px 6px;border:1px solid var(--cv-color-border);border-radius:5px;background:var(--cv-color-background);color:inherit;min-width:120px}
.cv-rp-param-check{flex-direction:row;align-items:center;gap:6px}
.cv-rp-param-required>span::after{content:" *";color:var(--cv-color-negative,#b91c1c)}
.cv-rp-params button{font:inherit;font-size:.9em;padding:5px 12px;border:1px solid var(--cv-color-primary);border-radius:6px;background:var(--cv-color-primary);color:#fff;cursor:pointer}
.cv-rp-params button.cv-rp-reset{background:transparent;color:inherit;border-color:var(--cv-color-border)}
.cv-rp-params-missing{padding:14px;color:var(--cv-color-muted);font-size:.95em}
.cv-rp-head{display:flex;gap:16px;align-items:flex-start;border-bottom:2px solid var(--cv-color-primary);padding-bottom:10px;margin-bottom:14px}
.cv-rp-head img{max-height:56px;max-width:160px}
.cv-rp-head .cv-rp-title{margin:0;font-size:1.6em;line-height:1.2}
.cv-rp-head .cv-rp-subtitle{margin:2px 0 0;font-size:1em;font-weight:500;color:var(--cv-color-muted)}
.cv-rp-company{margin-left:auto;text-align:right;font-size:.9em;color:var(--cv-color-muted);white-space:pre-line}
.cv-rp-meta{display:grid;grid-template-columns:max-content 1fr;gap:2px 12px;font-size:.9em;margin:0 0 14px}
.cv-rp-meta dt{color:var(--cv-color-muted)}.cv-rp-meta dd{margin:0}
.cv-rp-section{margin-bottom:18px;break-inside:avoid}
.cv-rp-section>h3{font-size:1.05em;margin:0 0 6px}
.cv-rp-section .cv-root{padding:0}
.cv-rp-foot{display:flex;justify-content:space-between;gap:12px;font-size:.85em;color:var(--cv-color-muted);border-top:1px solid var(--cv-color-border);padding-top:6px;margin-top:12px}
.cv-rp-wm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:5em;font-weight:700;color:rgba(100,116,139,.08);transform:rotate(-30deg);pointer-events:none;overflow:hidden}
.cv-report{position:relative}
.cv-rb-pages{display:flex;flex-direction:column;gap:14px;align-items:flex-start;padding:12px;background:var(--cv-color-surface);overflow:auto}
.cv-rb-scale{transform-origin:top left}
.cv-rb-page{position:relative;background:#fff;color:#0f172a;box-shadow:0 2px 12px rgba(15,23,42,.2);overflow:hidden;box-sizing:border-box;font-family:inherit}
.cv-rb-band{position:absolute;box-sizing:border-box}
.cv-rb-item{position:absolute;box-sizing:border-box;overflow:hidden;line-height:1.2;display:flex}
.cv-rb-item>span{display:block;width:100%;white-space:pre-wrap;overflow-wrap:anywhere}
.cv-rb-item.cv-rb-nowrap>span{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.cv-rb-line{position:absolute;box-sizing:border-box}
.cv-rb-box{position:absolute;box-sizing:border-box}
.cv-rb-image{position:absolute;box-sizing:border-box;overflow:hidden}
.cv-rb-image img{width:100%;height:100%;display:block}
.cv-rb-slot{position:absolute;box-sizing:border-box;overflow:hidden}
.cv-rb-slot .cv-root{padding:0}
.cv-rb-wm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:64pt;font-weight:700;color:rgba(100,116,139,.09);transform:rotate(-30deg);pointer-events:none}
@media print{.cv-rp-toolbar,.cv-rp-params{display:none}.cv-rp-section{break-inside:avoid}.cv-rp-break-before{break-before:page}.cv-rp-break-after{break-after:page}.cv-rb-pages{padding:0;gap:0;background:none;overflow:visible}.cv-rb-scale{transform:none!important}.cv-rb-page{box-shadow:none;break-after:page}}
`;

export class ReportComponent extends Component {
  static type = "report";
  /** @type {import("../core/registry.js").ComponentInstance[]} */
  children = [];
  /** @type {Map<string, import("../core/registry.js").ComponentInstance>} Components embedded in band items, by page:band:item key. */
  bandChildren = new Map();
  /** @type {HTMLIFrameElement|null} */
  printFrame = null;
  /** @type {import("./bands.js").BandLayout|null} */
  layout = null;
  /** @type {ResolvedPage[]} */
  resolvedPages = [];
  /** @type {import("./parameters.js").ParameterDef[]} */
  parameterDefs = [];
  /** @type {Record<string, unknown>} Values of the report's own parameters. */
  paramValues = {};
  /** @type {Record<string, unknown>} Pending (unapplied) form edits. */
  pendingParams = {};
  /** @type {Map<string, Record<string, unknown>[]>} Option rows fetched for optionsFrom.datasource. */
  optionRows = new Map();
  /** @type {HTMLElement|null} */
  pagesHost = null;
  /** @type {Promise<void>} */
  sectionsReady = Promise.resolve();
  /** @type {Promise<void>} */
  bandsReady = Promise.resolve();

  /**
   * @param {import("../core/context.js").RenderContext} ctx
   * @param {Record<string, unknown>} spec
   */
  constructor(ctx, spec) {
    super(ctx, spec);
    this.initParams();
  }

  initParams() {
    this.parameterDefs = normalizeParameters(this.spec.parameters);
    const provided = {
      ...this.ctx.params,
      .../** @type {Record<string, unknown>} */ (this.spec.params ?? {}),
      ...(this.parent ? this.inheritedParams() : {}),
    };
    this.paramValues = {
      .../** @type {Record<string, unknown>} */ (this.spec.params ?? {}),
      ...initialParams(this.parameterDefs, provided),
    };
    this.pendingParams = { ...this.paramValues };
  }

  /** Parameters set by an enclosing subreport (via its scope). */
  inheritedParams() {
    const p = this.parent?.scope().params;
    return p && typeof p === "object" ? /** @type {Record<string, unknown>} */ (p) : {};
  }

  /** Expression scope with the report's parameters layered over the global ones. */
  scope() {
    const base = super.scope();
    const inherited = this.parent ? this.inheritedParams() : {};
    return {
      ...base,
      params: { ...this.ctx.params, ...inherited, ...this.paramValues },
      title: this.spec.title,
    };
  }

  usesContextParams() {
    return this.parameterDefs.length > 0 || super.usesContextParams();
  }

  /** @param {HTMLElement} target */
  mount(target) {
    ensureStyles("cv-report", CSS);
    target.classList.add("cv-report");
    const page = /** @type {Record<string, unknown>} */ (this.spec.page ?? {});
    if (page.preview && !this.spec.bands && !this.spec.embedded) {
      const g = pageGeometry(page);
      target.classList.add("cv-report-preview");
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

  /** Translator for the module's UI strings in the render locale. */
  get t() {
    return translator(MESSAGES, this.ctx.locale);
  }

  /** Running footer templates; page numbers in the render language unless the spec sets one. */
  footerSpec() {
    return /** @type {Record<string, string>} */ (this.spec.footer ?? { right: this.t("pageOf") });
  }

  /** @returns {import("./model.js").HeaderModel} */
  header() {
    const labels = /** @type {Record<string, string>} */ ({});
    for (const t of collectTables(this.sectionModelsSync())) {
      for (const c of t.columns) labels[c.key] = c.header;
    }
    return headerModel(this.headerSpec(), {
      locale: this.ctx.locale,
      filters: this.ctx.filters,
      labels,
    });
  }

  /** Spec with interpolated title/subtitle and parameter lines merged into `meta`. */
  headerSpec() {
    const meta = Array.isArray(this.spec.meta) ? this.spec.meta : [];
    const params = this.spec.parametersSummary === false
      ? []
      : parametersSummary(this.parameterDefs, this.paramValues, { locale: this.ctx.locale });
    return /** @type {Record<string, any>} */ ({
      ...this.spec,
      title: this.text(this.spec.title),
      subtitle: this.text(this.spec.subtitle),
      meta: [...params, ...meta],
    });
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
    if (this.spec.showToolbar && !this.spec.embedded) {
      const bar = el("div", { class: "cv-rp-toolbar" });
      for (
        const [label, format] of [
          ["PDF", "pdf"],
          ["Excel", "xlsx"],
          ["Word", "docx"],
          ["HTML", "html"],
          ["CSV", "csv"],
          [this.t("print"), "print"],
        ]
      ) {
        const b = el("button", { text: label, attrs: { type: "button", "data-format": format } });
        b.addEventListener("click", () => {
          const run = format === "print" ? this.print() : this.download(format);
          run.catch((err) => this.ctx.reportError(err));
        });
        bar.append(b);
      }
      this.el.append(bar);
    }
    if (this.parameterDefs.length && this.spec.showParameters !== false) {
      this.el.append(this.renderParamsForm());
    }
    this.renderHeaderBand();
  }

  /** Title/company/meta block (re-rendered when parameters change). */
  renderHeaderBand() {
    if (!this.el || this.spec.bands) return; // banded reports draw their own header band
    /** @type {HTMLElement[]} */
    const nodes = [];
    const h = headerModel(this.headerSpec(), {
      locale: this.ctx.locale,
      filters: this.ctx.filters,
    });
    const head = el("div", { class: "cv-rp-head" });
    if (h.logo && isSafeUrl(h.logo, { allowDataImage: true })) {
      head.append(el("img", { attrs: { src: h.logo, alt: "" } }));
    }
    const titles = el("div", { children: [el("h2", { class: "cv-rp-title", text: h.title })] });
    if (h.subtitle) titles.append(el("p", { class: "cv-rp-subtitle", text: h.subtitle }));
    head.append(titles);
    const company = [
      h.company.name,
      h.company.address,
      taxLine(h.company, this.ctx.locale),
      h.company.phone,
      h.company.email,
    ].filter(Boolean).join("\n");
    if (company) head.append(el("div", { class: "cv-rp-company", text: company }));
    nodes.push(head);
    if (h.meta.length) {
      const dl = el("dl", { class: "cv-rp-meta" });
      for (const m of h.meta) {
        dl.append(el("dt", { text: m.label }), el("dd", { text: m.value }));
      }
      nodes.push(dl);
    }
    if (typeof this.spec.watermark === "string" && this.spec.watermark) {
      nodes.push(el("div", { class: "cv-rp-wm", text: this.text(this.spec.watermark) }));
    }
    if (this.body) this.body.before(...nodes);
    else this.el.append(...nodes);
  }

  refreshHeader() {
    if (!this.el) return;
    for (
      const n of this.el.querySelectorAll(
        ":scope > .cv-rp-head, :scope > .cv-rp-meta, :scope > .cv-rp-wm",
      )
    ) n.remove();
    this.renderHeaderBand();
  }

  // ---------------------------------------------------------------- parameters

  renderParamsForm() {
    const form = el("form", { class: "cv-rp-params", attrs: { novalidate: "" } });
    const auto = this.spec.autoApply === true;
    for (const def of this.parameterDefs) {
      if (def.hidden) continue;
      const wrap = el("label", {
        class: `cv-rp-param${def.required ? " cv-rp-param-required" : ""}${
          def.type === "boolean" ? " cv-rp-param-check" : ""
        }`,
        attrs: { "data-param": def.name },
      });
      const caption = el("span", { text: def.label });
      const current = this.pendingParams[def.name];
      /** @type {HTMLInputElement|HTMLSelectElement} */
      let input;
      if (def.type === "select" || def.type === "multiselect") {
        const select = /** @type {HTMLSelectElement} */ (el("select"));
        if (def.type === "multiselect") select.multiple = true;
        else select.append(el("option", { text: def.placeholder ?? "—", attrs: { value: "" } }));
        const opts = parameterOptions(def, this.rows, this.optionRows.get(def.name));
        for (const o of opts) {
          const option = /** @type {HTMLOptionElement} */ (el("option", {
            text: o.label,
            attrs: { value: String(o.value) },
          }));
          const sel = Array.isArray(current)
            ? current.map(String).includes(String(o.value))
            : current !== undefined && String(current) === String(o.value);
          if (sel) option.selected = true;
          select.append(option);
        }
        input = select;
        if (def.optionsFrom?.datasource && !this.optionRows.has(def.name)) {
          this.loadOptionRows(def);
        }
      } else {
        const inp = /** @type {HTMLInputElement} */ (el("input"));
        inp.type = def.type === "number"
          ? "number"
          : def.type === "date"
          ? "date"
          : def.type === "boolean"
          ? "checkbox"
          : "text";
        if (def.placeholder) inp.placeholder = def.placeholder;
        if (def.min !== undefined) inp.min = String(def.min);
        if (def.max !== undefined) inp.max = String(def.max);
        if (def.step !== undefined) inp.step = String(def.step);
        if (def.pattern) inp.pattern = def.pattern;
        if (def.type === "boolean") inp.checked = current === true;
        else if (current !== undefined && current !== null) inp.value = String(current);
        input = inp;
      }
      input.name = def.name;
      if (def.help) input.title = def.help;
      input.addEventListener("change", () => {
        this.pendingParams[def.name] = this.readInput(def, input);
        if (auto) this.applyParams();
      });
      if (def.type === "boolean") wrap.append(input, caption);
      else wrap.append(caption, input);
      form.append(wrap);
    }
    if (!auto) {
      const apply = el("button", { text: this.t("apply"), attrs: { type: "submit" } });
      form.append(apply);
    }
    const reset = el("button", {
      text: this.t("reset"),
      class: "cv-rp-reset",
      attrs: { type: "button" },
    });
    reset.addEventListener("click", () => {
      this.pendingParams = initialParams(
        this.parameterDefs,
        /** @type {any} */ (this.spec.params ?? {}),
      );
      this.applyParams();
    });
    form.append(reset);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.applyParams();
    });
    return form;
  }

  /**
   * @param {import("./parameters.js").ParameterDef} def
   * @param {HTMLInputElement|HTMLSelectElement} input
   */
  readInput(def, input) {
    if (input instanceof HTMLSelectElement) {
      if (def.type === "multiselect") {
        return coerceParam(def, [...input.selectedOptions].map((o) => o.value));
      }
      return coerceParam(def, input.value);
    }
    if (def.type === "boolean") return input.checked;
    return coerceParam(def, input.value);
  }

  /** @param {import("./parameters.js").ParameterDef} def */
  loadOptionRows(def) {
    const ds = def.optionsFrom?.datasource;
    if (!ds) return;
    this.optionRows.set(def.name, []);
    this.ctx.resolveData({ datasource: ds }).then((res) => {
      if (!this.mounted) return;
      this.optionRows.set(def.name, res.rows);
      this.rerenderParamsForm();
    }).catch((err) => this.ctx.reportError(err, `$.parameters.${def.name}`));
  }

  rerenderParamsForm() {
    const old = this.el?.querySelector(":scope > .cv-rp-params");
    if (!old) return;
    old.replaceWith(this.renderParamsForm());
  }

  /** Applies the pending form values: global parameters unless embedded, then re-render/refetch. */
  applyParams() {
    const values = { ...this.pendingParams };
    for (const k of Object.keys(values)) if (values[k] === undefined) delete values[k];
    this.paramValues = values;
    this.ctx.events.emit("report:params", { id: this.spec.id, params: { ...values } });
    if (!this.spec.embedded) {
      // Shared state: datasources and sibling components interpolate params.* from the context.
      /** @type {Record<string, unknown>} */
      const patch = {};
      for (const d of this.parameterDefs) patch[d.name] = values[d.name];
      this.ctx.setParams(patch); // emits "params" → this component refetches or re-applies
      return;
    }
    if (this.datasourceUsesParams()) this.refetch();
    else this.applyData(this.rows);
  }

  /**
   * @param {Record<string, unknown>} spec
   * @param {Record<string, unknown>[]} [rows]
   */
  update(spec, rows) {
    this.spec = spec;
    this.initParams();
    super.update(spec, rows);
  }

  /** @param {Record<string, unknown>[]} rows */
  applyData(rows) {
    // Parameter values set through the context (handle.setParams) win over stale local ones.
    for (const d of this.parameterDefs) {
      if (this.ctx.params[d.name] !== undefined && !this.spec.embedded) {
        const v = coerceParam(d, this.ctx.params[d.name]);
        if (v !== undefined) this.paramValues[d.name] = v;
      }
    }
    this.pendingParams = { ...this.paramValues };
    super.applyData(rows);
  }

  // ---------------------------------------------------------------- content

  /** @param {import("../core/data/pipeline.js").PipelineResult} result */
  renderContent(result) {
    const body = this.body;
    if (!body) return;
    for (const child of this.children) child.destroy();
    this.children = [];
    this.destroyBandChildren();
    this.layout = null;
    this.resolvedPages = [];
    this.el?.querySelector(":scope > .cv-rp-foot")?.remove();
    this.rerenderParamsForm();
    this.refreshHeader();
    const missing = missingRequired(this.parameterDefs, this.paramValues);
    if (missing.length) {
      const labels = missing.map((n) => this.parameterDefs.find((d) => d.name === n)?.label ?? n);
      body.append(
        el("div", {
          class: "cv-rp-params-missing",
          text: this.t("requiredParams", { names: labels.join(", ") }),
        }),
      );
      this.sectionsReady = Promise.resolve();
      this.bandsReady = Promise.resolve();
      return;
    }
    if (this.spec.bands) this.renderBands(result);
    this.renderSections(result);
  }

  /** @param {import("../core/data/pipeline.js").PipelineResult} result */
  renderSections(result) {
    const body = this.body;
    if (!body) return;
    const specs = /** @type {Record<string, unknown>[]} */ (this.spec.components ?? []);
    /** @type {Promise<unknown>[]} */
    const pending = [];
    /** @type {(import("../core/registry.js").ComponentInstance | undefined)[]} */
    const mounted = new Array(specs.length);
    specs.forEach((childSpec, index) => {
      const section = el("section", { class: "cv-rp-section" });
      if (childSpec.pageBreak === "before") section.classList.add("cv-rp-break-before");
      if (childSpec.pageBreak === "after") section.classList.add("cv-rp-break-after");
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
    if (!this.spec.bands) this.renderFooter();
  }

  /**
   * Banded layout: paginates the rows and draws every page as paper with absolutely positioned
   * items; component items are mounted into slots and tracked for export.
   * @param {import("../core/data/pipeline.js").PipelineResult} result
   */
  renderBands(result) {
    const body = this.body;
    if (!body) return;
    const layout = layoutBands(result.rows, this.spec, {
      scope: { ...this.scope(), totals: result.totals ?? {}, groups: result.groups ?? [] },
      locale: this.ctx.locale,
    });
    this.layout = layout;
    const pages = resolvePages(layout, {
      locale: this.ctx.locale,
      title: this.text(this.spec.title),
      dateText: this.dateText(),
    });
    this.resolvedPages = pages;
    const host = el("div", { class: "cv-rb-pages", attrs: { "data-pages": String(pages.length) } });
    const scale = el("div", { class: "cv-rb-scale" });
    host.append(scale);
    this.pagesHost = scale;
    /** @type {Promise<unknown>[]} */
    const pending = [];
    const watermark = typeof this.spec.watermark === "string" ? this.text(this.spec.watermark) : "";
    for (const page of pages) {
      const paper = el("div", {
        class: "cv-rb-page",
        attrs: { "data-page": String(page.number) },
        style: {
          width: `${page.width}mm`,
          height: `${page.height}mm`,
          "font-family": typeof this.spec.fontFamily === "string" ? this.spec.fontFamily : "",
        },
      });
      for (const box of page.bandBoxes) {
        const bg = safeColor(box.background);
        if (!bg) continue;
        paper.append(el("div", {
          class: `cv-rb-band cv-rb-band-${box.band}`,
          style: {
            left: `${box.x}mm`,
            top: `${box.y}mm`,
            width: `${box.w}mm`,
            height: `${box.h}mm`,
            background: bg,
          },
        }));
      }
      for (const item of page.items) {
        const node = this.renderBandItem(item, result);
        if (!node) continue;
        paper.append(node.el);
        if (node.pending) pending.push(node.pending);
      }
      if (watermark) paper.append(el("div", { class: "cv-rb-wm", text: watermark }));
      scale.append(paper);
    }
    body.append(host);
    this.bandsReady = Promise.all(pending).then(() => undefined);
    this.fitPages();
  }

  /**
   * @param {ResolvedItem} item
   * @param {import("../core/data/pipeline.js").PipelineResult} result
   * @returns {{ el: HTMLElement, pending?: Promise<unknown> }|null}
   */
  renderBandItem(item, result) {
    const s = item.style;
    /** @type {Record<string, string>} */
    const pos = {
      left: `${item.x}mm`,
      top: `${item.y}mm`,
      width: `${item.w}mm`,
      height: `${item.h}mm`,
    };
    const border = borderCss(s.border);
    const bg = safeColor(s.background);
    switch (item.kind) {
      case "line": {
        const color = safeColor(s.color) ?? "#0f172a";
        const vertical = item.w === 0 || (item.h > 0 && item.h > item.w);
        return {
          el: el("div", {
            class: "cv-rb-line",
            style: {
              ...pos,
              ...(vertical
                ? { "border-left": `${s.lineWidth ?? 0.5}pt solid ${color}`, width: "0" }
                : { "border-top": `${s.lineWidth ?? 0.5}pt solid ${color}`, height: "0" }),
              opacity: s.opacity !== undefined ? String(s.opacity) : "",
            },
          }),
        };
      }
      case "box":
        return {
          el: el("div", {
            class: "cv-rb-box",
            style: {
              ...pos,
              background: bg ?? "",
              border: border ?? "",
              "border-radius": s.radius ? `${s.radius}mm` : "",
              opacity: s.opacity !== undefined ? String(s.opacity) : "",
            },
          }),
        };
      case "image": {
        const wrap = el("div", { class: "cv-rb-image", style: { ...pos, border: border ?? "" } });
        if (item.src && isSafeUrl(item.src, { allowDataImage: true })) {
          wrap.append(el("img", {
            attrs: { src: item.src, alt: "" },
            style: { "object-fit": item.fit ?? "contain" },
          }));
        }
        return { el: wrap };
      }
      case "component": {
        const slot = el("div", {
          class: "cv-rb-slot",
          style: { ...pos, background: bg ?? "", border: border ?? "" },
        });
        if (!item.spec || !item.key) return { el: slot };
        const rowsFor = this.rowsForBandItem(item, result);
        const base = /** @type {Record<string, unknown>} */ (item.spec);
        const childSpec = {
          ...base,
          ...(base.data || base.datasource ? {} : { data: rowsFor }),
          ...(base.height === undefined
            ? { height: Math.max(16, Math.round(item.h * MM_PX)) }
            : {}),
          ...(base.params === undefined && this.paramValues ? { params: this.paramValues } : {}),
        };
        const key = item.key;
        const pending = mountChild(this.ctx, childSpec, slot, this).then((instance) => {
          if (instance) this.bandChildren.set(key, instance);
        });
        return { el: slot, pending };
      }
      default: {
        const node = el("div", {
          class: `cv-rb-item${s.wrap === false ? " cv-rb-nowrap" : ""}`,
          attrs: { "data-band": item.band },
          style: {
            ...pos,
            "font-size": `${s.fontSize ?? 9}pt`,
            "font-weight": s.bold ? "700" : "",
            "font-style": s.italic ? "italic" : "",
            "text-decoration": s.underline ? "underline" : "",
            "font-family": s.font ?? "",
            color: safeColor(s.color) ?? "",
            background: bg ?? "",
            border: border ?? "",
            "border-radius": s.radius ? `${s.radius}mm` : "",
            padding: `${s.padding ?? 0.5}mm`,
            "text-align": s.align ?? "left",
            "align-items": s.valign === "middle"
              ? "center"
              : s.valign === "bottom"
              ? "flex-end"
              : "flex-start",
            opacity: s.opacity !== undefined ? String(s.opacity) : "",
          },
          children: [el("span", { text: item.text ?? "" })],
        });
        return { el: node };
      }
    }
  }

  /**
   * Rows handed to a component embedded in a band: the detail row, the group's rows or all rows.
   * @param {ResolvedItem} item
   * @param {import("../core/data/pipeline.js").PipelineResult} result
   */
  rowsForBandItem(item, result) {
    const layout = this.layout;
    if (!layout || !item.key) return result.rows;
    const [pageNo, seq] = item.key.split(":");
    const page = layout.pages[Number(pageNo) - 1];
    const inst = page?.bands.find((b) => String(b.seq) === seq);
    if (!inst) return result.rows;
    if (inst.band === "detail" && inst.scope.row) {
      return [/** @type {Record<string, unknown>} */ (inst.scope.row)];
    }
    const group = /** @type {any} */ (inst.scope.group);
    if (group && Array.isArray(group.rows)) return group.rows;
    return result.rows;
  }

  /** Scales paper pages down when the container is narrower than the page. */
  fitPages() {
    const scale = this.pagesHost;
    const host = scale?.parentElement;
    if (!scale || !host || !this.resolvedPages.length) return;
    const pageWidthPx = this.resolvedPages[0].width * MM_PX;
    const available = host.clientWidth - 24;
    const k = available > 0 ? Math.min(1, available / pageWidthPx) : 1;
    scale.style.transform = k < 1 ? `scale(${k.toFixed(4)})` : "";
    scale.style.width = `${pageWidthPx}px`;
    const totalHeight = this.resolvedPages.reduce((a, p) => a + p.height * MM_PX, 0) +
      14 * Math.max(0, this.resolvedPages.length - 1);
    host.style.height = k < 1 ? `${Math.ceil(totalHeight * k) + 24}px` : "";
  }

  destroyBandChildren() {
    for (const inst of this.bandChildren.values()) inst.destroy();
    this.bandChildren.clear();
  }

  renderFooter() {
    if (!this.el) return;
    const f = this.footerSpec();
    const vars = { page: 1, pages: 1, date: this.dateText(), title: this.text(this.spec.title) };
    const texts = [
      runningText(f.left, vars),
      runningText(f.center, vars),
      runningText(f.right, vars),
    ];
    if (!texts.some(Boolean)) return;
    this.el.append(
      el("div", { class: "cv-rp-foot", children: texts.map((t) => el("span", { text: t })) }),
    );
  }

  dateText() {
    const d = this.spec.date;
    if (d === false) return "";
    return formatValue(d === true || d === undefined ? new Date() : d, "date", {
      locale: this.ctx.locale,
    });
  }

  // ---------------------------------------------------------------- export

  /**
   * Full report model (waits for every section, including charts, and every band component).
   * @returns {Promise<ReportModel>}
   */
  async buildModel() {
    await this.sectionsReady;
    await this.bandsReady;
    /** @type {ReportSection[]} */
    const sections = [];
    if (this.layout) {
      const table = bandsToTable(this.layout, {
        locale: this.ctx.locale,
        title: this.text(this.spec.title),
      });
      if (table) sections.push(table);
    }
    for (const child of this.children) {
      const m = await child.exportModel?.();
      if (!m) continue;
      const meta = /** @type {any} */ (child).sectionMeta ?? {};
      sections.push({ ...m, pageBreak: meta.pageBreak, sectionTitle: meta.sectionTitle });
    }
    const colors = this.ctx.theme.colors ?? {};
    const page = /** @type {Record<string, unknown>} */ (this.spec.page ?? {});
    /** @type {ResolvedPage[]|undefined} */
    let pages;
    if (this.layout) {
      pages = [];
      for (const p of this.resolvedPages) {
        /** @type {ResolvedItem[]} */
        const items = [];
        for (const item of p.items) {
          if (item.kind !== "component") {
            items.push(item);
            continue;
          }
          const inst = item.key ? this.bandChildren.get(item.key) : undefined;
          const m = inst ? await inst.exportModel?.() : null;
          if (m && m.kind === "image") {
            items.push({ ...item, kind: "image", src: m.dataUrl, fit: "contain", spec: undefined });
          } else if (m && (m.kind === "text" || m.kind === "stat")) {
            items.push({ ...item, kind: "text", text: m.text, spec: undefined });
          } else if (m && m.kind === "table") {
            items.push({
              ...item,
              kind: "text",
              text: m.rows.map((r) => r.cells.map((c) => c.text).join("  ")).join("\n"),
              spec: undefined,
            });
          }
        }
        pages.push({ ...p, items });
      }
    }
    return {
      header: this.header(),
      page,
      sections,
      pages,
      footer: this.footerSpec(),
      pageHeader: /** @type {any} */ (this.spec.header ?? {}),
      bandedRunning: this.layout
        ? {
          pageHeader: Boolean(this.layout.bands.pageHeader),
          pageFooter: Boolean(this.layout.bands.pageFooter),
        }
        : undefined,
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
   * @param {string} format "pdf" | "xlsx" | "docx" | "html" | "png" | "csv" | "json" | "model"
   * @param {{ separator?: string, scale?: number }} [opts]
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
      case "docx": {
        const { renderDocx } = await import("./docx.js");
        return renderDocx(model);
      }
      case "png": {
        const { renderImage } = await import("./image.js");
        const g = pageGeometry(model.page);
        return renderImage(buildHtml(model), {
          width: Math.round(g.width * MM_PX),
          scale: opts.scale ?? 2,
        });
      }
      case "csv": {
        const tables = collectTables(model.sections);
        if (!tables.length) {
          throw new CodlookVizError(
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
        throw new CodlookVizError(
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
      : (this.text(this.spec.title) || this.t("fileName")).replace(/[^\p{L}\p{N}_-]+/gu, "_");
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
    if (!win) throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Print frame unavailable");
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
    for (const child of this.bandChildren.values()) child.resize?.();
    this.fitPages();
  }

  destroy() {
    for (const child of this.children) child.destroy();
    this.children = [];
    this.destroyBandChildren();
    this.printFrame?.remove();
    this.printFrame = null;
    super.destroy();
  }
}

/**
 * CSS border shorthand from an item border spec (string or { width, color }).
 * @param {unknown} border
 */
export function borderCss(border) {
  if (!border) return undefined;
  if (typeof border === "string") {
    const parts = border.trim().split(/\s+/);
    const color = parts.find((p) => safeColor(p)) ?? "#0f172a";
    const width = parts.find((p) => /^[\d.]+(pt|px|mm)?$/.test(p)) ?? "0.3pt";
    return `${/^[\d.]+$/.test(width) ? `${width}pt` : width} solid ${color}`;
  }
  if (typeof border === "object") {
    const b = /** @type {{ width?: number, color?: string }} */ (border);
    return `${typeof b.width === "number" ? b.width : 0.3}pt solid ${
      safeColor(b.color) ?? "#0f172a"
    }`;
  }
  return undefined;
}
