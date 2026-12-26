// "subreport": embeds another report (inline spec or a JSON URL) as a section or a band item.
// Parameters are mapped from the parent scope (`{{ rows[0].account }}`), rows are inherited
// unless the child has its own data, and the child's export model flows into the parent's PDF,
// Excel, Word and HTML output.

import { Component } from "../core/component.js";
import { el } from "../core/dom.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { interpolateDeep } from "../core/expression/evaluator.js";
import { mountChild } from "../core/render.js";
import { assertRequestUrl } from "../core/sanitize.js";
import { isPlainObject } from "../core/safe.js";

/** @type {Map<string, Promise<Record<string, unknown>>>} */
const specCache = new Map();

/**
 * Loads a report spec from a URL once (same origin or http(s); never data:/javascript:).
 * @param {string} url
 * @returns {Promise<Record<string, unknown>>}
 */
export function loadReportSpec(url) {
  let p = specCache.get(url);
  if (!p) {
    p = (async () => {
      assertRequestUrl(url);
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) {
        throw new CodlookVizError(
          ErrorCodes.DATASOURCE_FAILED,
          `Subreport ${url} failed: HTTP ${res.status}`,
        );
      }
      const json = await res.json();
      if (!isPlainObject(json) || json.type !== "report") {
        throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          `Subreport ${url} is not a report spec`,
        );
      }
      return json;
    })();
    p.catch(() => specCache.delete(url));
    specCache.set(url, p);
  }
  return p;
}

export class SubreportComponent extends Component {
  static type = "subreport";
  /** @type {import("../core/registry.js").ComponentInstance|null} */
  child = null;
  /** @type {Promise<void>} */
  childReady = Promise.resolve();

  /**
   * Parameters for the child: templates evaluated against the parent scope (not this
   * component's own, which already contains them).
   * @returns {Record<string, unknown>}
   */
  childParams() {
    const raw = isPlainObject(this.spec.params) ? this.spec.params : {};
    return /** @type {Record<string, unknown>} */ (interpolateDeep(raw, super.scope()));
  }

  /**
   * Scope seen by the child report: parent scope with the mapped params layered on top.
   * @returns {Record<string, unknown>}
   */
  scope() {
    const base = super.scope();
    return {
      ...base,
      params: { ...(/** @type {any} */ (base.params) ?? {}), ...this.childParams() },
    };
  }

  /** @param {import("../core/data/pipeline.js").PipelineResult} result */
  renderContent(result) {
    const body = this.body;
    if (!body) return;
    this.child?.destroy();
    this.child = null;
    const source = this.spec.report;
    const specPromise = typeof source === "string"
      ? loadReportSpec(source)
      : Promise.resolve(/** @type {Record<string, unknown>} */ (source));
    const slot = el("div", { class: "cv-subreport-body" });
    body.append(slot);
    this.childReady = specPromise.then(async (reportSpec) => {
      if (!this.mounted) return;
      if (!isPlainObject(reportSpec)) {
        throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          "subreport.report must be a report spec or URL",
        );
      }
      const inherit = this.spec.inheritData !== false && !reportSpec.data && !reportSpec.datasource;
      const childSpec = {
        ...reportSpec,
        type: "report",
        embedded: true,
        showToolbar: false,
        params: {
          ...(isPlainObject(reportSpec.params) ? reportSpec.params : {}),
          ...this.childParams(),
        },
        ...(inherit ? { data: result.rows } : {}),
      };
      const instance = await mountChild(this.ctx, childSpec, slot, this);
      if (instance) this.child = instance;
    }).catch((err) => {
      this.renderError(err);
      this.ctx.reportError(err, this.spec.id ? `#${this.spec.id}` : "$.subreport");
    });
  }

  /** @returns {Promise<import("../core/registry.js").ExportModel|null>} */
  async exportModel() {
    await this.childReady;
    const m = await this.child?.exportModel?.();
    if (!m) return null;
    const title = this.text(this.spec.title);
    return title && m.kind === "group" ? { ...m, title } : m;
  }

  resize() {
    this.child?.resize?.();
  }

  destroy() {
    this.child?.destroy();
    this.child = null;
    super.destroy();
  }
}
