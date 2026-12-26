// Layout containers: "row" (horizontal flex), "column" (vertical stack). Children share
// the parent's context and data; a child without its own data inherits the container's rows.

import { Component } from "../component.js";
import { el } from "../dom.js";
import { mountChild } from "../render.js";

/** @param {string} type */
const containerSchema = (type) => ({
  type: "object",
  required: ["components"],
  properties: {
    type: { const: type },
    components: { type: "array", items: { type: "object", required: ["type"] } },
    gap: { type: ["number", "string"], default: 16 },
    minColumnWidth: { type: ["number", "string"], default: 240 },
    inheritData: { type: "boolean", default: true },
  },
});

export class ContainerComponent extends Component {
  static type = "row";
  /** @type {import("../registry.js").ComponentInstance[]} */
  children = [];

  /** @param {import("../data/pipeline.js").PipelineResult} result */
  renderContent(result) {
    if (!this.body) return;
    const type = /** @type {typeof ContainerComponent} */ (this.constructor).type;
    const gap = this.spec.gap;
    const min = this.spec.minColumnWidth;
    this.body.classList.add(type === "row" ? "cv-row" : "cv-column");
    this.body.style.setProperty(
      "--cv-row-gap",
      typeof gap === "number" ? `${gap}px` : String(gap ?? "16px"),
    );
    this.body.style.setProperty(
      "--cv-col-min",
      typeof min === "number" ? `${min}px` : String(min ?? "240px"),
    );
    for (const child of this.children) child.destroy();
    this.children = [];
    const specs = /** @type {Record<string, unknown>[]} */ (this.spec.components ?? []);
    for (const childSpec of specs) {
      const slot = el("div", { class: type === "row" ? "cv-col" : "cv-stack-item" });
      const span = /** @type {Record<string, unknown>} */ (childSpec).span;
      if (typeof span === "number") slot.style.flexGrow = String(span);
      this.body.append(slot);
      const withData = this.spec.inheritData !== false && !childSpec.data && !childSpec.datasource
        ? { ...childSpec, data: result.rows }
        : childSpec;
      mountChild(this.ctx, withData, slot, this).then((instance) => {
        if (instance) this.children.push(instance);
      });
    }
  }

  resize() {
    for (const child of this.children) child.resize?.();
  }

  /** @returns {Promise<import("../registry.js").GroupModel>} */
  async exportModel() {
    const type = /** @type {typeof ContainerComponent} */ (this.constructor).type;
    const items = [];
    for (const child of this.children) {
      const m = await child.exportModel?.();
      if (m) items.push(m);
    }
    return {
      kind: "group",
      layout: type === "row" ? "row" : "column",
      title: this.text(this.spec.title) || undefined,
      items,
    };
  }

  destroy() {
    for (const child of this.children) child.destroy();
    this.children = [];
    super.destroy();
  }
}

export class ColumnComponent extends ContainerComponent {
  static type = "column";
}

/** @type {import("../registry.js").ComponentDefinition} */
export const rowDefinition = {
  schema: containerSchema("row"),
  container: true,
  create: (ctx, spec) => new ContainerComponent(ctx, spec),
  description: "Horizontal flex layout.",
};

/** @type {import("../registry.js").ComponentDefinition} */
export const columnDefinition = {
  schema: containerSchema("column"),
  container: true,
  create: (ctx, spec) => new ColumnComponent(ctx, spec),
  description: "Vertical stack layout.",
};
