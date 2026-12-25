// "stat": a KPI card showing one aggregated value with optional comparison and trend.

import { Component } from "../component.js";
import { aggregate } from "../data/aggregate.js";
import { el } from "../dom.js";
import { ensureStyles } from "../dom.js";
import { evalExpression } from "../expression/evaluator.js";
import { formatValue, signClass } from "../format.js";
import { getPath } from "../safe.js";

const CSS = `
.lc-stat .lc-body{display:flex;flex-direction:column;gap:4px}
.lc-stat .lc-stat-value{font-size:1.9em;font-weight:600;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.lc-stat .lc-stat-label{color:var(--lc-color-muted);font-size:.9em}
.lc-stat .lc-stat-delta{font-size:.9em;font-variant-numeric:tabular-nums}
.lc-stat .lc-stat-delta::before{content:"";display:inline-block;width:0;height:0;margin-right:4px;border-left:4px solid transparent;border-right:4px solid transparent;vertical-align:middle}
.lc-stat .lc-stat-delta.lc-positive::before{border-bottom:6px solid currentColor}
.lc-stat .lc-stat-delta.lc-negative::before{border-top:6px solid currentColor}
.lc-stat .lc-stat-delta.lc-zero::before{display:none}
`;

export const schema = {
  type: "object",
  properties: {
    type: { const: "stat" },
    field: { type: "string", description: "Field to aggregate." },
    fn: { type: "string", default: "sum", description: "Aggregator (sum, avg, count, ...)." },
    expr: {
      type: "string",
      description: "Expression evaluated with rows/totals in scope; overrides field/fn.",
    },
    value: {
      type: ["number", "string", "null"],
      description: "Static value; overrides everything else.",
    },
    format: { type: ["string", "object"], default: "number" },
    label: { type: "string" },
    compare: {
      type: "object",
      description: "Comparison value for delta display.",
      properties: {
        field: { type: "string" },
        fn: { type: "string", default: "sum" },
        expr: { type: "string" },
        value: { type: ["number", "string", "null"] },
        mode: { type: "string", enum: ["percent", "absolute"], default: "percent" },
        label: { type: "string" },
        invert: {
          type: "boolean",
          default: false,
          description: "Treat a decrease as positive (e.g. costs).",
        },
      },
    },
    colorBySign: { type: "boolean", default: false },
    card: { type: "boolean", default: true },
  },
};

export class StatComponent extends Component {
  static type = "stat";

  /** @param {HTMLElement} target */
  mount(target) {
    ensureStyles("lc-stat", CSS);
    if (this.spec.card !== false) target.classList.add("lc-card");
    super.mount(target);
  }

  /**
   * @param {{ field?: string, fn?: string, expr?: string, value?: unknown }} src
   * @param {import("../data/pipeline.js").PipelineResult} result
   */
  resolveValue(src, result) {
    if (src.value !== undefined) return src.value;
    if (src.expr) return evalExpression(src.expr, this.scope());
    if (src.field) {
      const fn = src.fn ?? "sum";
      const key = `${fn}_${src.field}`;
      if (result.totals && key in result.totals) return result.totals[key];
      return aggregate(result.allRows, [{ field: src.field, fn, as: "v" }]).v;
    }
    return result.allRows.length;
  }

  /** @returns {import("../registry.js").StatModel|null} */
  exportModel() {
    if (!this.result) return null;
    const value = this.resolveValue(/** @type {any} */ (this.spec), this.result);
    const delta = this.body?.querySelector(".lc-stat-delta")?.textContent ?? undefined;
    return {
      kind: "stat",
      title: this.text(this.spec.title) || undefined,
      label: this.text(this.spec.label) || undefined,
      text: formatValue(value, /** @type {any} */ (this.spec.format), { locale: this.ctx.locale }),
      value,
      delta: delta || undefined,
    };
  }

  /** @param {import("../data/pipeline.js").PipelineResult} result */
  renderContent(result) {
    if (!this.body) return;
    const value = this.resolveValue(/** @type {any} */ (this.spec), result);
    const format = /** @type {any} */ (this.spec.format);
    const valueEl = el("div", {
      class: "lc-stat-value",
      text: formatValue(value, format, { locale: this.ctx.locale }),
    });
    const sign = this.spec.colorBySign ? signClass(value) : "";
    if (sign) valueEl.classList.add(sign);
    this.body.append(valueEl);
    const label = this.text(this.spec.label);
    if (label) this.body.append(el("div", { class: "lc-stat-label", text: label }));

    const compare = /** @type {any} */ (this.spec.compare);
    if (compare) {
      const base = this.resolveValue(compare, result);
      const cur = Number(getPath({ v: value }, "v"));
      const prev = Number(base);
      if (Number.isFinite(cur) && Number.isFinite(prev)) {
        let delta;
        let text;
        if (compare.mode === "absolute") {
          delta = cur - prev;
          text = formatValue(delta, {
            ...(typeof format === "object" ? format : { type: format }),
            sign: "always",
          }, { locale: this.ctx.locale });
        } else {
          delta = prev === 0 ? null : ((cur - prev) / Math.abs(prev)) * 100;
          text = delta === null
            ? "—"
            : formatValue(delta / 100, { type: "percent", precision: 1, sign: "always" }, {
              locale: this.ctx.locale,
            });
        }
        const sign = delta === null ? "" : signClass(compare.invert ? -delta : delta);
        const deltaEl = el("div", { class: `lc-stat-delta ${sign}`.trim(), text });
        if (compare.label) {
          deltaEl.append(
            " ",
            el("span", { class: "lc-stat-label", text: this.text(compare.label) }),
          );
        }
        this.body.append(deltaEl);
      }
    }
  }
}

/** @type {import("../registry.js").ComponentDefinition} */
export default {
  schema,
  create: (ctx, spec) => new StatComponent(ctx, spec),
  description: "KPI card with a single aggregated value and optional comparison.",
};
